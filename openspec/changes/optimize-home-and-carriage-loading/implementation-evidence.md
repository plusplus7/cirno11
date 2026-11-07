# Implementation evidence — optimize-home-and-carriage-loading

Latest accepted runtime: `20261108-loading-recovery-002412-dirty`; final controlled artifact is v6b, final exclusive public artifact is public-after-v2. Historical failed/intermediate results below are retained and superseded by the final acceptance sections.

## Scope and source

Baseline is the accepted36-post/11-photo/25-object production-build snapshot, frozen before edits at `output/performance/20261107/baseline-build`. Baseline public captures and controlled byte replay remain separately labelled. Full original cover bytes21,780,071 were captured into a private query-redacted fixture cache; neither baseline nor candidate measurements blocked images or substituted smaller originals. No business source Markdown, article HTML or media URLs rewritten.

## Tests-first and fixes

- Cover tests were red before responsive rendering/safe derivatives. Actual45.44MP source accepted under bounded100MP cap,960AVIF28,898bytes locally; actual serverbuild28,101bytes (codecplatformdifference). Sourcecover retained, local/public/private destinations/redirects/limits/SASrotation/cacheinvalidations/withdrawal tested. Independent review reproduced an unchecked1MBredirect-body drain under2KBlimit; redirect/rejectedstreams nowcancel, regressiongreen.
- Home responsive preload test initially found no earlyhint; intent browser test found no hoverprefetch. Matchingroutehints, lightweightmobileguard/sharedbootstrap and150msintent/deduplication added; phone/saveData/2g and failure recovery verified.
- V1 numeric smoke found proprequests starved openingframe despite fetchpriority; design clarified openingpaint-before-visible-object request initiation, retaining all25 incritical/fullreadychecks.
- V2 numericpass exposed genuine CSSregression (HTMLheight5504overrode responsivecover): redlayouttest delta5131px, fixedwrapperfloats/margins+heightauto,3nearbyphotosrestored. Harness nowchecks coveraspect/visiblephotodecode topreventfalsebudgetwin.
- Independent review heldmapJSON indefinitely and found prematureallRoom/initialready with0pins; productreadinessnowrequiresmapready andharnessindependentlyobserves successfulvalidatedJSON+exactpinIDs, includingempty/error/malformedcases. Baseline replay withnewguard within0.33% oldframe timing.
- Openinglake failure initiallyleft0objects; explicitfailurefallback retainscontent/homeexit/retry. Additionalredtestfoundinteriorfailedflagnotreset; retryclearsflag/remountsinterior. Failedfallback remainsinitial-readyfalse (red→green), controlsusable; bothnetworkfailures and heldmaprecover.
- Opsreview found pending-job checkrace; reviewedmaintenance503/socketdrain/SIGSTOP/persistedpendingcheck nowexcludeswrites beforestate snapshots/cutover/rollback. No rootprivilege bypass.

## Controlled final acceptance

Finalfrozen `candidate-build-v5`,fivecold/warm/direct/SPA samples each. Chrome156,1440×900DPR1,addedRTT150ms,download200000B/s,upload93750B/s,CPU4x;exactenvironment/hashes insavedreports.

| Metric | Baseline | Final | Gate |
|---|---:|---:|---:|
| Home encodedbodybytes |22,141,067|390,685|600,000|
| Criticalroom encodedbodybytes |2,019,428|1,304,031|1,800,000|
| Home medianLCPms |2,868|1,484|2,500|
| Directroom medianframems |9,053.7|3,452.4|3,500|
| SPAactivation medianframems |11,354.6|2,845.4|3,500|
| Fullroom medianms |14,703.8|7,727.9|12,000|
| MaxCLS |0|0|0.1|

Allgates true,all15roomobservations successfulmapJSON+10exactpins,all10homecold/warmvisualchecks true,3photosdecoded,all25objects andgenuine11roomphotocopiesretained. Finalreportprivacy/fidelityaudit zeroquery/cookie/dataURLpayloadleaks,zero36articleHTMLbodydifferences/originalcoverchanges/11photometadatachanges. Exactbaselinerepeat timingvariation<0.5%. Evidence: candidate-controlled-v5/summary.json,controlled-comparison-v5.json,candidate-v5-content-comparison.json under output/performance/20261107/.

## Functional and review verification

- Fresh npmcheck and26files/289tests pass locally,includingactualChromiumobserverregressions. Existingreleaseverifierpassed.
- Homeentry/motion/masks/hover/focus/Enter/Back/reduced/mobile/assetfailure/isolation; five-ratiofullscreen/internalreader/physicalhomeexit; motionblink/tufts/rail/pause; all3landscapes/poles/opaquecoverage; wallmapmanualtrip/HTTP503/malformed200retry; curated25objects/recentallocations/11decodedrealphotos/32olderposts/exacttargetfocus; coverlayout; loadinglifecycle; bothopeningfailurerecovery; saveData/2g/mobileprefetchsuppression and deferredsnowfailure allpassed.
- Enlargedclosed-eye crop and fullroomcapture visuallyinspected: expression/registration,alphaedges/perspective/shadows,antiquepaperanddynamicpinsretained.
- Independentsecurity/architecture/opsreview cleared reportedimportantfindings. nginx11Python,headers3Node andSRE6LinuxSTOP/CONTintegrationtests pass; shellsyntax/diffchecks pass.

## Production rollout status

Actual configuredproductioncontentbuild staged at `/var/www/cirno11/staging/20261107-loading-144402-dirty/app-candidate`. Genuine server source cover warmed via existingvalidatedhelper under120sbound; normalproductionbuild retainschecksumverifiedservercache ontransienttimeout. Candidateproof36byte-identicalbodies/97inlineURLs/11photometadata/10points/25objects, API4010loopbacksession/authmap/releasechecks pass; servercheck/releaseverify pass. ServerVitest283passed with6browsercasesunavailable becauseChromiumnotinstalled; those6passed inlocalfullsuite, notmisreported asremotepasses.

The operator applied the pinned nginx script successfully; SRE independently verified applied configuration SHA256 `4e3e4cf2ea4903cbb4981b9af0de24bb161cfe45f9836fdd174b93ff6614a299`, actual h2/HTTP200 and HTTP/1.1 compatibility. Guarded activation completed around2026-11-07 15:57:40UTC. Active static release is `/var/www/cirno11/releases/20261107-loading-144402-dirty`; supervised API PID19892 binds only127.0.0.1:4000; candidate4010 stopped and maintenance flag removed. Previous app/static/nginx/publish-state backups remain available with guarded rollback commands.

Fresh public hosting report passes17 checks, including immutable generated images, revalidated stable data, bounded media and private/no-store APIs. Public source comparison preserves36 article bodies,97 inline references and11 photo metadata records. Authenticated map reads return10 placements; anonymous reads401 and missing-CSRF write403; no production fixtures or owner-map edits were made. See `resources/DEPLOY_2026-11-07_LOADING.md` for exact hashes, commands, backup paths and rollback order. Independent public browser regressions and five-sample actual-network measurements remain in progress; controlled timing gates are not substituted for public results.

Public browser reruns now pass home animation/hover/focus/entry/Back/mobile/reduced-motion/isolation; five-ratio fullscreen/internal reader/physical home exit/restored scroll; intent/decorative lifecycle/deduplication; lake and interior failure/retry and held-map readiness; wall-map manual trip and503/malformed-JSON recovery; curated25objects/11decoded photos/32older articles/exact targets/manifest recovery. Browser-only intercepted failure fixtures never write production state. Initial parallel public runs hit local5s/30s waits and some transient asset/lazy failures; actual public functional wait override is explicit, and failures remain recorded separately from successful reruns. No product timing gate was relaxed. Public performance sampling still in progress.

The full grouped public policy regression remains unverified after repeated90s initial-ready waits, including bundledChrome156 and installed stableChrome152. An isolated save-data hover/focus/entry flow passed, and the local policy suite passed; neither substitutes for this failed public group. The public sampler retained an incomplete SPA attempt with two unavailable props. SRE log inspection found no observed404/unexpected5xx or nginx errors in the correlated window, but some200 responses had incomplete bodies. Cause is unclassified; no evidence currently justifies changing product code or rolling back the verified service. Final public acceptance tasks6.4/6.5 remain blocked on reliable complete public asset transfers and policy verification.

## Recovery correction (7.x)

Public failure investigation exposed a fixable mounted-state recovery gap: terminal prop decode errors were swallowed without a retry path. The design/spec/tasks were updated before correction. New console-abort browser test first failed because “重试收藏图片” was absent; explicit failed state and retry/remount restored25objects and readiness (green). Independent review then reproduced successful photo fallback leaving readiness failed. A new real-photo fallback test confirmed the10s failed-ready state before the correction; SVG load/error transitions now invalidate and resnapshot current displayed hrefs, with unavailable markers checked before full readiness. Both tests pass against the freshly built final candidate. Failed SVG URLs remain observable rather than disappearing from the dependency set. New controlled/profile/review/deployment acceptance is required before7.2 or final public tasks can complete.

Final correction candidate `output/performance/20261108/candidate-build-v6b` passed the same five-sample controlled gates: home390,683B/LCP1468ms; critical room1,304,224B; direct frame3457.3ms, SPA2850.3ms, full room7733.5ms, CLS0. All25observations succeeded with no failed requests or missing fixtures; cover geometry/photo count and independent map checks all pass. These supersede the earlier v5 figures for the correction. A plain-rsbuild intermediate snapshot was rejected by the home visual guard (embedded data did not match prepared public data); its incomplete-content timings were discarded. Proper `npm run build:public-preview -- output/carriage/public-snapshot` rebuilt consistent content, retained36articles and passed fresh recovery/cover-layout verification. Full292tests and independent correction review passed. SRE is activating the genuine production-content correction after its independent build/content/auth checks; final public acceptance remains pending.

## Final public acceptance

Exclusive genuine publicV2 (`output/performance/20261108/public-after-v2/summary.json`) uses Chromium156,1440x900DPR1, normalTLS, no proxy/fixture/interception/network or CPU emulation, Singapore-labelled egress (physical runner location/access technology unverified). All25observations succeeded: five homecold/homewarm/directcold/directwarm/SPA each. No failed requests, allh2, no unresolved encoded-body sizes, zeroCLS, all public visual/content/byte gates true. Actual payload home388,327B and critical room1,304,213B; responsivecover28,101B. All warm reloads transferred0body bytes with real304/cache reuse. Medians: homeLCP5252ms, directframe9203.5ms, SPAactivationframe4360.3ms, fullroom14336.1ms. Directfirst fullroom94432.6ms is retained, demonstrating substantial public variance; these are not controlled gate results. The configured120s timeout applies per Playwright operation, not a total case wall-time bound. Prior V1 SPA failure and its missing accounting remain preserved; historical public baseline has3coldhome/3colddirect and singlewarm/SPA observations, never inventedfive-run baseline.

New-release public home/motion/entry/Back/phone/isolation, fiveaspectfullscreen/internalreader/physicalhomeexit, openinglake/interiorfailure/retry, explicitpropfailure/retry, genuinephotofallback and heldmapreadiness scripts passed. Public policy progressed through saveData/2g/mobile successfully, then an extra deferred-snow test could not reach its fault-injection step because initialfullreadiness exceeded90s; retain this incomplete extra check rather than calling it a pass. Full local policy test passed. SRE transport/auth/source/content checks passed on the same active release, preserving36bodies/97inline references/11photo metadata/10pins/25objects. There is no remaining mandatory implementation/public regression blocker; public long-tail latency and the incomplete extra snow probe remain documented limitations.

Final deployment/rollback record: `resources/DEPLOY_2026-11-08_LOADING_RECOVERY.md`, linked from DEPLOY/LOADING_SRE resources, read and verified by the main agent. Final `npm run check` passed and `npm test` passed26files/292tests after the final code and measurement corrections. All27OpenSpec tasks are verified complete; no archive, commit or push was requested/performed.
