/* Bounded offline IPC adapter around the pinned ip2region C99 reader. */
#define _POSIX_C_SOURCE 200809L
#define _DARWIN_C_SOURCE 1
#include "xdb_api.h"
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdint.h>
#include <sys/stat.h>
#include <unistd.h>

#define PREFIX (256U + 524288U)
#define PAIR_MAX (64U * 1024U * 1024U)
#define REGION_MAX 4096U
#define RESPONSE_MAX 8192U
struct database { xdb_searcher_t search; xdb_vector_index_t *vector; size_t size; char header[256]; struct stat initial; };
static int fail(const char *reason) { fprintf(stderr,"traffic-geo: %s\n",reason); return 1; }
static void close_db(struct database *db) { xdb_close(&db->search); free(db->vector); }

static int open_db(struct database *db,const char *path,int version,int vector) {
    struct stat info; char *header=db->header; unsigned int start,end,width=version==4?14U:38U;
    int fd=open(path,O_RDONLY|O_NOFOLLOW|O_NONBLOCK);
    if(fd<0) return 1;
    if(fstat(fd,&info)||!S_ISREG(info.st_mode)||info.st_nlink!=1||info.st_size<PREFIX||info.st_size>PAIR_MAX) { close(fd); return 1; }
    db->initial=info;db->size=(size_t)info.st_size; db->search.handle=fdopen(fd,"rb");
    if(!db->search.handle) { close(fd); return 1; }
    db->search.version=version==4?XDB_IPv4:XDB_IPv6;
    FILE *file=db->search.handle;db->search.header=db->header;
    if(fread(header,1,256,file)!=256) return 1;
    if(xdb_le_get_uint16((char *)header,0)!=3 || xdb_le_get_uint16((char *)header,16)!=version || xdb_le_get_uint16((char *)header,18)!=4) return 1;
    start=xdb_le_get_uint32((char *)header,8);end=xdb_le_get_uint32((char *)header,12);
    if(start<PREFIX||end<start||(end-start)%width||(uint64_t)end+width!=db->size) return 1;
    xdb_vector_index_t *index=xdb_load_vector_index(file);
    if(!index) return 1;
    for(unsigned int i=0;i<524288U;i+=8) {
        unsigned int a=xdb_le_get_uint32(index->buffer,(int)i),b=xdb_le_get_uint32(index->buffer,(int)i+4);
        if((!a)!=(!b) || (a&&(a<start||b<a||(b>end&&!(i==524280U&&b==end+width))||(a-start)%width||(b-start)%width))) { free(index); return 1; }
    }
    if(vector) { db->vector=index;db->search.v_index=index; } else free(index);
    /* Validate all references with constant memory; never trust disk lengths or pointers. */
    if(fseek(file,(long)start,SEEK_SET)) return 1;
    for(unsigned int p=start;p<=end;p+=width) {
        char entry[38]; if(fread(entry,1,width,file)!=width) return 1;
        unsigned int length=(unsigned int)xdb_le_get_uint16(entry,version==4?8:32);
        unsigned int pointer=xdb_le_get_uint32(entry,version==4?10:34);
        if(length>REGION_MAX || (length&&(pointer<PREFIX||(uint64_t)pointer+length>start))) return 1;
    }
    return 0;
}

static int unchanged(struct database *db) {
    struct stat now;if(fstat(fileno(db->search.handle),&now)) return 0;
    const struct stat *old=&db->initial;
    if(old->st_dev!=now.st_dev||old->st_ino!=now.st_ino||old->st_size!=now.st_size||old->st_mtime!=now.st_mtime||old->st_ctime!=now.st_ctime) return 0;
#ifdef __APPLE__
    return old->st_mtimespec.tv_nsec==now.st_mtimespec.tv_nsec&&old->st_ctimespec.tv_nsec==now.st_ctimespec.tv_nsec;
#else
    return old->st_mtim.tv_nsec==now.st_mtim.tv_nsec&&old->st_ctim.tv_nsec==now.st_ctim.tv_nsec;
#endif
}

static int utf8_valid(const unsigned char *s,size_t n) {
    for(size_t i=0;i<n;) {
        unsigned int c=s[i++],value;int more;
        if(c==0) return 0;
        if(c<128) continue;
        if(c>=194&&c<=223) { value=c&31;more=1; }
        else if(c>=224&&c<=239) { value=c&15;more=2; }
        else if(c>=240&&c<=244) { value=c&7;more=3; } else return 0;
        if(i+(size_t)more>n) return 0;
        for(int j=0;j<more;j++) { c=s[i++];if((c&192)!=128) return 0;value=(value<<6)|(c&63); }
        if((more==1&&value<128)||(more==2&&value<2048)||(more==3&&value<65536)||value>0x10ffff||(value>=0xd800&&value<=0xdfff)) return 0;
    }
    return 1;
}
static int response(const char *ip,const char *region,size_t length) {
    char out[RESPONSE_MAX+1];size_t used=0;int prefix=snprintf(out,sizeof(out),"{\"ip\":\"%s\",\"region\":\"",ip);
    if(prefix<0||(size_t)prefix>=sizeof(out)) return fail("output-limit");
    used=(size_t)prefix;
    for(size_t i=0;i<length;i++) {
        unsigned char c=(unsigned char)region[i];char escaped[7];const char *chunk=region+i;size_t count=1;
        if(c<32) { snprintf(escaped,sizeof(escaped),"\\u%04x",c);chunk=escaped;count=6; }
        else if(c=='"'||c=='\\') { escaped[0]='\\';escaped[1]=(char)c;chunk=escaped;count=2; }
        if(used+count+3>RESPONSE_MAX) return fail("output-limit");
        memcpy(out+used,chunk,count);used+=count;
    }
    memcpy(out+used,"\"}\n",3);used+=3;
    if(fwrite(out,1,used,stdout)!=used||fflush(stdout)) return fail("output-failed");
    return 0;
}
int main(int argc,char **argv) {
    const char *v4=NULL,*v6=NULL;int vector=1,cache_seen=0,result=0;struct database db4={0},db6={0};
    signal(SIGPIPE,SIG_IGN);
    for(int i=1;i<argc;i+=2) {
        if(i+1>=argc) return fail("usage");
        if(!strcmp(argv[i],"--ipv4")&&!v4) v4=argv[i+1];
        else if(!strcmp(argv[i],"--ipv6")&&!v6) v6=argv[i+1];
        else if(!strcmp(argv[i],"--cache")&&!cache_seen) { cache_seen=1;if(!strcmp(argv[i+1],"file")) vector=0;else if(strcmp(argv[i+1],"vector")) return fail("usage"); }
        else return fail("usage");
    }
    if(!v4||!v6) return fail("usage");
    if(open_db(&db4,v4,4,vector)||open_db(&db6,v6,6,vector)||db4.size+db6.size>PAIR_MAX) { result=fail("database-invalid");goto done; }
    for(;;) {
        char line[46];size_t length=0;int c;
        while((c=fgetc(stdin))!=EOF&&c!='\n') {
            if(c==0||length>=45) { result=fail("input-invalid");goto done; }
            line[length++]=(char)c;
        }
        if(c==EOF) { if(length||ferror(stdin)) result=fail("input-invalid");break; }
        line[length]='\0';bytes_ip_t ip[16];xdb_version_t *version=xdb_parse_ip(line,ip,sizeof(ip));
        if(!length||!version) { result=fail("input-invalid");break; }
        char raw[REGION_MAX+1];xdb_region_buffer_t region;
        xdb_region_buffer_init(&region,raw,sizeof(raw));memset(raw,255,sizeof(raw));
        struct database *db=version->id==4?&db4:&db6;
        if(xdb_search(&db->search,ip,version->bytes,&region)) { result=fail("lookup-failed");break; }
        /* Last NUL is the reader's terminator; embedded NULs must not truncate validation. */
        size_t n=sizeof(raw);while(n>0&&(unsigned char)raw[n-1]!=0) n--;
        if(!n||!utf8_valid((unsigned char *)raw,n-1)) { result=fail("region-invalid");break; }
        if(response(line,raw,n-1)) { result=1;break; }
    }
done:
    if(!result&&(!unchanged(&db4)||!unchanged(&db6))) result=fail("database-changed");
    close_db(&db4);close_db(&db6);return result;
}
