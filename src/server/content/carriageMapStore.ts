import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { validateCarriageMap, type CarriageMapDocument } from '../../shared/carriageMap';
export class CarriageMapError extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}
export class CarriageMapStore {
  private pending: Promise<unknown> = Promise.resolve();
  constructor(private readonly filename = process.env.CARRIAGE_MAP_PATH || path.join(process.cwd(),'config/carriage-map.json'), private readonly seedRoot = path.join(process.cwd(),'config')) {}
  async read(): Promise<CarriageMapDocument> {
    let raw: unknown;
    try { raw = JSON.parse(await fs.readFile(this.filename,'utf8')); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const [placements,trips] = await Promise.all(['carriage-placements.json','carriage-trips.json'].map(async file => JSON.parse(await fs.readFile(path.join(this.seedRoot,file),'utf8'))));
      raw = {placements,trips};
    }
    const map = validateCarriageMap(raw);
    return {...map, revision:createHash('sha256').update(JSON.stringify(map)).digest('hex')};
  }
  save(input: unknown): Promise<CarriageMapDocument> {
    const operation = this.pending.then(async () => {
      let map;
      try { map = validateCarriageMap(input); }
      catch (error) { throw new CarriageMapError(error instanceof Error ? error.message : '地图数据无效'); }
      const current = await this.read();
      if ((input as CarriageMapDocument).revision !== current.revision) throw new CarriageMapError('地图已被修改，请重新加载后再保存。',409);
      await fs.mkdir(path.dirname(this.filename),{recursive:true});
      const temp = `${this.filename}.${randomUUID()}.tmp`;
      try { await fs.writeFile(temp,JSON.stringify(map,null,2)+'\n',{mode:0o600,flag:'wx'}); await fs.rename(temp,this.filename); }
      finally { await fs.rm(temp,{force:true}); }
      return this.read();
    });
    this.pending = operation.catch(() => {});
    return operation;
  }
}
