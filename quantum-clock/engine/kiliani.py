"""Eight public Kiliani evidence checks. Standard library only. Run with archive path, revision, clock JSON, output JSON, optional --discover."""
import sys,json,csv,re,hashlib,time,datetime,urllib.request,urllib.parse
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
paths=["docs/data/variants.json","docs/assets/vatican/high-resolution-index.csv","docs/assets/family/orthogonal-evidence.json","docs/assets/patrimonium/rights-transmission.json","texts/passio-minor/witness-concordance.json","family/orthogonal-evidence.md","docs/assets/family/armorial/manifest.json","family/maternal-killion-line.md"]
queries=[
['"Passio Kiliani"','"Franz Emmerich" AND Kilian','"Passiones vitaeque sanctorum"'],
['"Bonifatius" AND "Kilian"','"Vita Burchardi"','"Würzburg" AND "Burchard"'],
['"Passio maior" AND Kilian','"Vat.lat.8565"','"Sanctorum certamina" AND Kiliani'],
['"Georg Christoph Kilian"','"Kilian" AND "Hämmerle"','"Kilian" AND "Augsburger Kupferstecher"'],
['"Heckenauer" AND Augsburg','"Heggenauer" AND Augsburg','"Pflegschaftsbücher" AND Augsburg'],
['"Johann Kilian" AND Wappen','"Kilian" AND "Wappenbrief"','"Kilian" AND "Reichsadelsakten"'],
['"Pennsylvania German Pioneers"','"Killian" AND "Orange County"','"Dragon" AND "Philadelphia" AND "1749"'],
['"Gollachgau" AND Würzburg','"Werngau" AND Würzburg','"Die Urkunden Arnolfs"']]
def check(i):
    read=lambda k:(root/paths[k]).read_text(encoding="utf8")
    obj=lambda k:json.loads(read(k))
    if i==0:
        rows=obj(4)['witnesses']
        return dict(catalogue=len(rows),disagreements={r['shelfmark']:r['differences'] for r in rows if r.get('differences')})
    if i==1:
        rows=obj(0)
        return dict(readings=len(rows),lemmas=len({(r['page_printed'],r['lemma_no']) for r in rows}),
          closing=[(r['variant_id'],r['reading'],r['witnesses']) for r in rows if r['page_printed']==10])
    if i==2:
        rows=list(csv.DictReader(read(1).splitlines()))
        vat={int(r['locus']):int(r['scan']) for r in rows if r['shelfmark']=='Vat.lat.8565'}
        return dict(indexed=len(rows),unique_hashes=len({r['sha256'] for r in rows}),missing=[n for n in range(366,381) if n not in vat],page_to_scan=vat)
    if i==3:
        rows=obj(6)['scans']
        return dict(impressions=Counter(r['event'] for r in rows),unique_hashes=len({r['sha256'] for r in rows}),largest_W05=max((r['width']*r['height'],r['file']) for r in rows if r['event']=='W05'))
    if i in (4,5):
        pattern=['Heckenauer|Heggenauer','Wappenbrief|221[.]19|221[.]20|armorial|coat of arms'][i-4]
        rows=obj(2)['records']
        return dict(register={r['id']:r['source'] for r in rows if re.search(pattern,json.dumps(r),re.I)},matching_lines=[n for n,l in enumerate(read(5).splitlines(),1) if re.search(pattern,l,re.I)])
    if i==6:
        return {term:[n for n,l in enumerate(read(7).splitlines(),1) if term.lower() in l.lower()] for term in ['Dragon','Wilmington','Orange County','Philadelphia','1749']}
    rows=obj(3)['concordance']
    return dict(total=len(rows),classes=Counter(r['classification'] for r in rows),omitted=[r['name_889'] for r in rows if r['classification'].startswith('omitted')])
def discover(i,roundno,cache):
    q,page=roundno
    url='https://archive.org/advancedsearch.php?'+urllib.parse.urlencode({'q':'mediatype:texts AND ('+q+')','fl[]':'identifier','rows':20,'page':page,'output':'json','sort[]':'identifier asc'})
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Kiliani-public-bibliography/1.0'}),timeout=12) as r:
            data=json.loads(r.read(500000))['response']
        ids=[d['identifier'] for d in data['docs'] if re.fullmatch('[a-zA-Z0-9_.-]+',d.get('identifier',''))]
        cache[url]=dict(query=q,page=page,total=data['numFound'],candidates=sorted(set(ids)),day=datetime.datetime.now(datetime.timezone.utc).date().isoformat())
        print('Catalogue candidates only',i+1,len(ids))
    except Exception as e:
        print('Catalogue unavailable',i+1,type(e).__name__,getattr(e,'code',''))
        return False
    return True
if __name__=='__main__':
    start=time.perf_counter()
    root,rev,clock,out=sys.argv[1:5]
    root=Path(root);out=Path(out)
    tick=json.loads(Path(clock).read_text())['receipt']['logical_ticks']
    old=json.loads(out.read_text()) if out.exists() else {}
    def safe(i):
        try:return dict(track=i+1,result=check(i))
        except Exception as e:return dict(track=i+1,error=type(e).__name__)
    with ThreadPoolExecutor(8) as pool: results=list(pool.map(safe,range(8)))
    cache=dict(old.get('catalogue',{}))
    details=dict(old.get('details',{}))
    if '--discover' in sys.argv:
        now=datetime.datetime.now(datetime.timezone.utc)
        # Page one first, then follow real result counts. Refresh each page once per UTC day.
        for i,topics in enumerate(queries):
            work=[]
            for q in topics:
                pages={r['page']:r for r in cache.values() if r['query']==q}
                n=min(5, max(1,(pages.get(1,{}).get('total',0)+19)//20))
                for page in range(1,n+1):
                    if pages.get(page,{}).get('day')!=now.date().isoformat():
                        work.append((page,q))
            if work:
                page,q=min(work,key=lambda t:(t[0],topics.index(t[1])))
                if not discover(i,(q,page),cache):
                    print('::warning::Catalogue unavailable. Prior results retained.')
                    break
                time.sleep(1.2)
        # Bounded second hop. Keep only public bibliographic metadata and OCR availability.
        candidates=sorted({x for entry in cache.values() for x in entry['candidates']})
        pending=sorted(candidates,key=lambda x:details.get(x,{}).get('day',''))
        for identifier in [x for x in pending if x not in details or (now.date()-datetime.date.fromisoformat(details[x]['day'])).days>=30][:8]:
            if not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9_.-]*',identifier):continue
            try:
                url='https://archive.org/metadata/'+identifier
                req=urllib.request.Request(url,headers={'User-Agent':'Kiliani-public-bibliography/1.0'})
                with urllib.request.urlopen(req,timeout=8) as r:data=json.loads(r.read(4000000))
                m=data['metadata']
                if m['identifier']!=identifier:continue
                details[identifier]=dict(day=now.date().isoformat(),title=str(m.get('title',''))[:260],date=str(m.get('date',''))[:40],url='https://archive.org/details/'+identifier,ocr_listed=any(str(f.get('name','')).endswith('_djvu.txt') for f in data.get('files',[])))
                print('Metadata indexed',identifier)
            except Exception as e:
                print('Metadata unavailable',identifier,type(e).__name__)
                if getattr(e,'code',None) in [429,503]:break
                details[identifier]=dict(day=now.date().isoformat(),unavailable=True)
            time.sleep(1.2)
    report=dict(details=details,schema='kiliani.scan.v1',revision=rev,inputs=paths,checks=results,catalogue=cache)
    if json.dumps(report,sort_keys=True)!=json.dumps({k:v for k,v in old.items() if k!='observation'},sort_keys=True):
        report['observation']=dict(utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),parent_tick=tick,cycle=tick//220,phase_tick=tick%220,clock='UTC / Kiliani logical parent')
        out.write_text(json.dumps(report,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    print('checks',len(results),'errors',sum('error' in r for r in results),'parent tick',tick,'elapsed',time.perf_counter()-start)
    if any('error' in r for r in results):raise SystemExit(1)
