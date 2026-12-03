"""Independent M3 oracle: Fraction geometry, hand-derived transactions, integer scoring.
Never imports TS/Kotlin or consumes their output. --write is a review-time operation.
"""
import argparse
import copy
import hashlib
import json
import math
from fractions import Fraction as F
from pathlib import Path
import core_v1_reference as v1

OUTPUT = Path(__file__).resolve().parents[3] / 'protocol/fixtures/core-v3/golden.json'
SEED = '00000001000000020000000300000004'
W = 1048576
P = v1.point
B = v1.bounds
CUTS = ['square', 'classic', 'geometric-template', 'voronoi']
PLAYS = ['fixed', 'free', 'mixed']
RULES = ['casual', 'classic', 'challenge', 'expert']


def digest(domain, value, version=3):
    return hashlib.sha256((f'puzzle:{domain}:v{version}\n' + v1.jcs(value)).encode()).hexdigest()


def rnd(n, d=1):
    n, d = F(n, d).as_integer_ratio()
    return (-1 if n < 0 else 1) * ((2*abs(n)+d)//(2*d))


class Random:
    def __init__(self, seed=SEED):
        self.s = [int(seed[i:i+8],16) for i in range(0,32,8)]

    def next(self, bound):
        def rot(x,k): return ((x<<k)|(x>>(32-k))) & 0xffffffff
        while True:
            a,b,c,d = self.s
            value = (rot((b*5)&0xffffffff,7)*9)&0xffffffff
            t = (b<<9)&0xffffffff
            c ^= a
            d ^= b
            self.s = [a^d,b^c,c^t,rot(d,11)]
            if value < (2**32//bound)*bound: return value % bound


def area(edge):
    def cross(a,b): return a['x']*b['y']-a['y']*b['x']
    if edge['kind']=='line': return F(cross(edge['start'],edge['end']))
    result=F(0)
    for s in edge['segments']:
        def co(axis):
            a,b,c,d=[s[k][axis] for k in ['start','control1','control2','end']]
            return [a,3*(b-a),3*(c-2*b+a),d-3*c+3*b-a]
        x,y=co('x'),co('y')
        result+=sum((F(x[i]*j*y[j]-y[i]*j*x[j],i+j) for i in range(4) for j in range(1,4)),F(0))
    return result


def make_piece(i,origin,boundary,edges):
    by_id={e['id']:e for e in edges}
    points=[]; neighbors=set(); border=False; a=F(0)
    for r in boundary:
        e=by_id[r['edgeId']]
        a+=area(e)*(-1 if r['reversed'] else 1)
        points += [e['start'],e['end']] if e['kind']=='line' else [p for s in e['segments'] for p in s.values()]
        if e['pieceB'] is None: border=True
        else: neighbors.add(e['pieceB'] if e['pieceA']==i else e['pieceA'])
    assert a>0
    return dict(id=i,origin=origin,localBounds=B(min(p['x'] for p in points)-origin['x'],min(p['y'] for p in points)-origin['y'],max(p['x'] for p in points)-origin['x'],max(p['y'] for p in points)-origin['y']),area2=f'{a.numerator}/{a.denominator}',boundary=boundary,neighborIds=sorted(neighbors),isBorderPiece=border)


def polygon_geometry(polygons):
    # One shared, quantized vertex set. Node long sides; label undirected physical edges lexically.
    vertices=sorted(set(p for poly in polygons for p in poly))
    paths=[]
    for poly in polygons:
        if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(poly,poly[1:]+poly[:1]))<0: poly=list(reversed(poly))
        path=[]
        for a,b in zip(poly,poly[1:]+poly[:1]):
            along=[v for v in vertices if (b[0]-a[0])*(v[1]-a[1])==(b[1]-a[1])*(v[0]-a[0]) and min(a[0],b[0])<=v[0]<=max(a[0],b[0]) and min(a[1],b[1])<=v[1]<=max(a[1],b[1]) and v!=b]
            along.sort(key=lambda v:(v[0]-a[0])*(b[0]-a[0])+(v[1]-a[1])*(b[1]-a[1]))
            path.extend(along)
        start=path.index(min(path)); paths.append(path[start:]+path[:start])
    owners={}
    for i,path in enumerate(paths,1):
        for a,b in zip(path,path[1:]+path[:1]): owners.setdefault(tuple(sorted([a,b])),[]).append(i)
    edges=[]; edge_ids={}
    for i,((a,b),ids) in enumerate(sorted(owners.items()),1):
        assert len(ids) in (1,2)
        edge_ids[a,b]=i
        edges.append(dict(id=i,kind='line',start=P(*a),end=P(*b),pieceA=ids[0],pieceB=ids[1] if len(ids)==2 else None))
    pieces=[]
    for i,path in enumerate(paths,1):
        boundary=[dict(edgeId=edge_ids[tuple(sorted([a,b]))],reversed=a>b) for a,b in zip(path,path[1:]+path[:1])]
        pieces.append(make_piece(i,P(min(p[0] for p in path),min(p[1] for p in path)),boundary,edges))
    return pieces,edges


def definition(cut, seed=SEED):
    base=copy.deepcopy(v1.build()['definition'])
    if cut=='square': return base
    rng=Random(seed)
    if cut=='classic':
        # Frozen profile in 1/1000 longitudinal, 1/240 normal units.
        profile=[[(0,0),(0,0),(300,0),(300,0)],[(300,0),(380,0),(420,-40),(400,-90)],[(400,-90),(380,-140),(420,-240),(500,-240)],[(500,-240),(580,-240),(620,-140),(600,-90)],[(600,-90),(580,-40),(620,0),(700,0)],[(700,0),(700,0),(1000,0),(1000,0)]]
        edges=copy.deepcopy(base['sharedEdges'])
        for e in edges:
            if e['pieceB'] is None: continue
            direction=-1 if rng.next(2)==0 else 1
            depth=rnd(W//2*18,100)
            dx=e['end']['x']-e['start']['x'];dy=e['end']['y']-e['start']['y']
            def point(p): return P(e['start']['x']+rnd(dx*p[0],1000)+(rnd(-p[1]*depth*direction,240) if dy else 0),e['start']['y']+rnd(dy*p[0],1000)+(rnd(p[1]*depth*direction,240) if dx else 0))
            e['kind']='cubic';e['segments']=[dict(zip(['start','control1','control2','end'],map(point,s))) for s in profile]
        pieces=[make_piece(p['id'],p['origin'],p['boundary'],edges) for p in base['pieces']]
        rows=columns=2;templates=[];perturb=0
    elif cut=='geometric-template':
        # For target4, the independently selected exact tiling is one T4.
        tiles=[[(0,0),(4,0),(2,2)],[(4,0),(4,4),(2,2)],[(4,4),(0,4),(2,2)],[(0,4),(0,0),(2,2)]]
        mx,my=rng.next(2),rng.next(2)
        polygons=[[(rnd((4-u if mx else u)*W,4),rnd((4-v if my else v)*W,4)) for u,v in poly] for poly in tiles]
        pieces,edges=polygon_geometry(polygons);rows=columns=1;templates=[4];perturb=0
    else:
        sites=[]
        for i in range(4):
            x=(i%2)*(W//2);y=(i//2)*(W//2)
            sites.append((x+W//4+rnd((W//2)*(rng.next(20001)-10000)*2500,100000000),y+W//4+rnd((W//2)*(rng.next(20001)-10000)*2500,100000000)))
        polygons=[]
        for i,(x,y) in enumerate(sites):
            poly=[(F(0),F(0)),(F(W),F(0)),(F(W),F(W)),(F(0),F(W))]
            # Exhaustive site order, different from optimized nearest-first TS.
            for j,(u,v) in enumerate(sites):
                if i==j: continue
                a,b,c=2*(u-x),2*(v-y),u*u+v*v-x*x-y*y
                out=[]
                for p,q in zip(poly,poly[1:]+poly[:1]):
                    dp=a*p[0]+b*p[1]-c;dq=a*q[0]+b*q[1]-c
                    if dp<=0:out.append(p)
                    if (dp<=0)!=(dq<=0):
                        t=dp/(dp-dq);out.append((p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])))
                poly=out
            polygons.append([(rnd(p[0]),rnd(p[1])) for p in poly])
        pieces,edges=polygon_geometry(polygons);rows=columns=2;templates=[];perturb=2500
    result=dict(protocolVersion=2,hashVersion='jcs-sha256-v2',generatorVersion={'classic':'classic-grid-v1','geometric-template':'template-tiling-v1','voronoi':'voronoi-halfplane-v1'}[cut],logicalWidth=W,logicalHeight=W,targetPieceCount=4,actualPieceCount=4,rows=rows,columns=columns,pieces=pieces,sharedEdges=edges,generation=dict(cutSeed=seed,perturbationBps=perturb,templateIds=templates))
    result['definitionHash']=digest('definition',result,2)
    return result


def template_extra(target, seed=SEED):
    catalog={
        6:[[(0,0),(1,0),(1,1),(0,2)],[(0,2),(1,1),(1,4),(0,4)],[(1,0),(3,0),(3,4)],[(1,0),(3,4),(1,4)],[(3,0),(4,0),(4,2),(3,2)],[(3,2),(4,2),(4,4),(3,4)]],
        7:[[(0,0),(4,0),(2,2)],[(0,0),(2,2),(0,4)],[(4,4),(2,4),(4,2)],[(4,0),(4,2),(3,1)],[(2,2),(3,1),(4,2),(3,3)],[(2,2),(3,3),(1,3)],[(0,4),(1,3),(3,3),(2,4)]],
    }
    rng=Random(seed);mx,my=rng.next(2),rng.next(2)
    polygons=[[(rnd((4-u if mx else u)*W,4),rnd((4-v if my else v)*W,4)) for u,v in poly] for poly in catalog[target]]
    pieces,edges=polygon_geometry(polygons)
    d=dict(protocolVersion=2,hashVersion='jcs-sha256-v2',generatorVersion='template-tiling-v1',logicalWidth=W,logicalHeight=W,targetPieceCount=target,actualPieceCount=target,rows=1,columns=1,pieces=pieces,sharedEdges=edges,generation=dict(cutSeed=seed,perturbationBps=0,templateIds=[target]))
    d['definitionHash']=digest('definition',d,2)
    return d


def config(cut,play,rule,d):
    return dict(protocolVersion=3,hashVersion='jcs-sha256-v3',generatorVersion=d['generatorVersion'],prngVersion='xoshiro128ss-v1',ruleVersion='rules-v1',scatterVersion='scatter-v1',scoringVersion='local-score-v1',imageId='独立参考/🧩',imageVersion='3',cutStrategy=cut,playMode=play,ruleMode=rule,scatterMode='tray',targetPieceCount=4,rotationEnabled=False,maxUndoSteps=50,cutSeed=SEED,scatterSeed=SEED,snapDistanceFp=rnd(math.isqrt(W*W//4)*{'casual':12,'classic':8,'challenge':8,'expert':4}[rule],100),referenceTimeMs=60000,timeLimitMs=120000 if rule=='challenge' else None)


def score(c,n,t):
    k={'classic':10000,'square':11000,'geometric-template':12000,'voronoi':13000}[c['cutStrategy']]*{'casual':10000,'classic':11000,'challenge':13000,'expert':15000}[c['ruleMode']]
    return rnd(n*10*k*(13*c['referenceTimeMs']+7*t),100000000*10*(c['referenceTimeMs']+t))


def progress(s,c):
    num=4-len(s['groups']) if c['playMode']=='free' else sum(len(g['pieceIds']) for g in s['groups'] if g['anchored'])
    den=3 if c['playMode']=='free' else 4
    complete=not s['tray'] and (len(s['groups'])==1 if c['playMode']=='free' else num==4)
    return dict(numerator=num,denominator=den,basisPoints=10000 if complete else min(9999,num*10000//den),completed=complete)


def case(c,d):
    singles=[v1.group(i,[i],0) for i in range(1,5)]
    workspace=B(-W,-W,2*W,2*W)
    initial=dict(offsets=[dict(pieceId=i,offset=P(0,0)) for i in range(1,5)],tray=[3,1,4,2],workspace=workspace,randomState=SEED)
    s=dict(revision='0',sequence=0,status='READY',groups=singles,tray=initial['tray'],workspace=workspace,randomState=SEED,clock=dict(lastAtMs=0,elapsedMs=0))
    stats=dict(moves=0,undos=0,merges=0,assistance=dict(preview=0,ghost=0,edges=0,minimap=0,organize=0));history=[];trace=[]
    def save(command,status=None,code=None):
        payload=dict(protocolVersion=3,snapshotVersion=3,hashVersion='jcs-sha256-v3',configHash=digest('config',c),definitionHash=d['definitionHash'],state=copy.deepcopy(s),statistics=copy.deepcopy(stats),historyHash=digest('history',history))
        snapshot=dict(**payload,history=copy.deepcopy(history),stateHash=digest('state',payload))
        trace.append(dict(command=command,status=status,code=code,snapshot=snapshot))
    def delta(groups,tray,removed=()): return dict(upsertGroups=copy.deepcopy(groups),removedGroupIds=list(removed),workspace=workspace,tray=copy.deepcopy(tray),randomState=SEED)
    save(None)
    commands=[dict(type='START',atMs=0),dict(type='PLACE_FROM_TRAY',pieceId=1,targetOffset=P(0,0),atMs=10),dict(type='PLACE_FROM_TRAY',pieceId=2,targetOffset=P(0,0),atMs=20),dict(type='RETURN_TO_TRAY',pieceId=1,atMs=25),dict(type='UNDO',atMs=30),dict(type='USE_ASSISTANCE',assistance='preview',atMs=35),dict(type='USE_ASSISTANCE',assistance='ghost',atMs=37),dict(type='USE_ASSISTANCE',assistance='edges',atMs=38),dict(type='PAUSE',atMs=40),dict(type='PLACE_FROM_TRAY',pieceId=2,targetOffset=P(0,0),atMs=50),dict(type='RESUME',atMs=90),dict(type='PLACE_FROM_TRAY',pieceId=2,targetOffset=P(0,0),atMs=100),dict(type='PLACE_FROM_TRAY',pieceId=3,targetOffset=P(0,0),atMs=110),dict(type='PLACE_FROM_TRAY',pieceId=4,targetOffset=P(0,0),atMs=120),dict(type='UNDO',atMs=130)]
    for cmd in commands:
        typ=cmd['type'];code=None
        if s['status']=='COMPLETED':code='GAME_COMPLETED'
        elif typ=='RETURN_TO_TRAY':code='ONLY_SINGLE_PIECE' if c['playMode']=='free' else 'LOCKED_GROUP'
        elif typ=='PLACE_FROM_TRAY' and s['status']=='PAUSED':code='INVALID_PHASE'
        elif typ=='USE_ASSISTANCE' and ((cmd['assistance']=='preview' and c['ruleMode']=='expert') or (cmd['assistance']=='ghost' and c['ruleMode'] in ['expert','challenge'])):code='ASSISTANCE_DISABLED'
        if code:save(cmd,'REJECTED',code);continue
        at=cmd['atMs'];s['clock']['elapsedMs']+=at-s['clock']['lastAtMs'] if s['status']=='RUNNING' or (s['status']=='PAUSED' and c['ruleMode']=='challenge') else 0;s['clock']['lastAtMs']=at
        s['sequence']+=1;s['revision']=str(s['sequence'])
        if typ=='START':s['status']='RUNNING'
        elif typ=='PAUSE':s['status']='PAUSED'
        elif typ=='RESUME':s['status']='RUNNING'
        elif typ=='USE_ASSISTANCE':stats['assistance'][cmd['assistance']]+=1
        elif typ=='UNDO':
            inv=history.pop()['inversePatch'];by_id={g['id']:g for g in s['groups']};by_id.update({g['id']:copy.deepcopy(g) for g in inv['upsertGroups']});s['groups']=sorted(by_id.values(),key=lambda g:g['id']);s['tray']=copy.deepcopy(inv['tray']);stats['undos']+=1
        else:
            i=cmd['pieceId'];old_tray=copy.deepcopy(s['tray']);s['tray']=[p for p in s['tray'] if p!=i];by_id={g['id']:g for g in s['groups']};original=[copy.deepcopy(by_id[i])];removed=[]
            if c['playMode']=='fixed':g={**by_id[i],'anchored':True}
            elif i==1:g={**by_id[i],'anchored':c['playMode']=='mixed'}
            else:
                prev=by_id[1];original.append(copy.deepcopy(prev));g=dict(id=1,pieceIds=sorted(prev['pieceIds']+[i]),offset=P(0,0),anchored=c['playMode']=='mixed');removed=[i];del by_id[i];stats['merges']+=1
            by_id[g['id']]=g;s['groups']=sorted(by_id.values(),key=lambda g:g['id']);stats['moves']+=1
            history.append(dict(sequence=s['sequence'],command=cmd,forwardPatch=delta([g],s['tray'],removed),inversePatch=delta(sorted(original,key=lambda g:g['id']),old_tray)))
            if progress(s,c)['completed']:s['status']='COMPLETED'
        save(cmd,'APPLIED')
    expected=dict(configHash=digest('config',c),definitionHash=d['definitionHash'],snapshots=[dict(stateHash=f['snapshot']['stateHash'],historyHash=f['snapshot']['historyHash'],progress=progress(f['snapshot']['state'],c),score=score(c,4,f['snapshot']['state']['clock']['elapsedMs']) if f['snapshot']['state']['status']=='COMPLETED' else None) for f in trace])
    return dict(config=c,initial=initial,trace=trace,expected=expected)


def extra_case(c,d,kind):
    workspace=B(-W,-W,2*W,2*W)
    offset=-W if kind=='organize' else 0
    groups=[v1.group(i,[i],offset,offset) for i in range(1,5)]
    tray=[] if kind=='organize' else [3,1,4,2]
    initial=dict(offsets=[dict(pieceId=g['id'],offset=g['offset']) for g in groups],tray=tray,workspace=workspace,randomState=SEED)
    state=dict(revision='0',sequence=0,status='READY',groups=copy.deepcopy(groups),tray=tray,workspace=workspace,randomState=SEED,clock=dict(lastAtMs=0,elapsedMs=0))
    stats=dict(moves=0,undos=0,merges=0,assistance=dict(preview=0,ghost=0,edges=0,minimap=0,organize=0));history=[];trace=[]
    def save(command,status=None,code=None):
        payload=dict(protocolVersion=3,snapshotVersion=3,hashVersion='jcs-sha256-v3',configHash=digest('config',c),definitionHash=d['definitionHash'],state=copy.deepcopy(state),statistics=copy.deepcopy(stats),historyHash=digest('history',history))
        trace.append(dict(command=command,status=status,code=code,snapshot=dict(**payload,history=copy.deepcopy(history),stateHash=digest('state',payload))))
    def delta(gs,random):return dict(upsertGroups=copy.deepcopy(gs),removedGroupIds=[],workspace=workspace,tray=tray,randomState=random)
    save(None);state.update(revision='1',sequence=1,status='RUNNING');save(dict(type='START',atMs=0),'APPLIED')
    if kind=='organize':
        rng=Random();ids=list(range(1,5))
        for i in range(3,0,-1):j=rng.next(i+1);ids[i],ids[j]=ids[j],ids[i]
        random=''.join(f'{v:08x}' for v in rng.s)
        step=W//2+rnd(W//2*10,100)
        arranged=[]
        for index,i in enumerate(ids):
            origin=d['pieces'][i-1]['origin'];arranged.append(v1.group(i,[i],-W+index*step-origin['x'],-W-origin['y']))
        arranged.sort(key=lambda g:g['id'])
        command=dict(type='ORGANIZE_PIECES',atMs=10)
        history.append(dict(sequence=2,command=command,forwardPatch=delta(arranged,random),inversePatch=delta(groups,SEED)))
        state.update(revision='2',sequence=2,groups=arranged,randomState=random,clock=dict(lastAtMs=10,elapsedMs=10));stats['moves']=1;stats['assistance']['organize']=1;save(command,'APPLIED')
        state.update(revision='3',sequence=3,groups=groups,randomState=SEED,clock=dict(lastAtMs=20,elapsedMs=20));history=[];stats['undos']=1;save(dict(type='UNDO',atMs=20),'APPLIED')
    else:
        if kind=='deadline-paused':
            state.update(revision='2',sequence=2,status='PAUSED',clock=dict(lastAtMs=30000,elapsedMs=30000));save(dict(type='PAUSE',atMs=30000),'APPLIED')
        cutoff=c['timeLimitMs']+(1 if kind=='deadline-late' else 0)
        state.update(revision=str(state['sequence']+1),sequence=state['sequence']+1,status='TIMED_OUT',clock=dict(lastAtMs=cutoff,elapsedMs=cutoff));save(dict(type='PLACE_FROM_TRAY',pieceId=4,targetOffset=P(0,0),atMs=cutoff),'APPLIED')
        save(dict(type='UNDO',atMs=cutoff+1),'REJECTED','GAME_TIMED_OUT')
    expected=dict(configHash=digest('config',c),definitionHash=d['definitionHash'],snapshots=[dict(stateHash=f['snapshot']['stateHash'],historyHash=f['snapshot']['historyHash'],progress=progress(f['snapshot']['state'],c),score=None) for f in trace])
    return dict(name=kind,config=c,initial=initial,trace=trace,expected=expected)


def build():
    definitions={cut:definition(cut) for cut in CUTS}
    definitions.update({f'geometric-template-T{n}':template_extra(n) for n in [6,7]})
    high_seed='fffffffffffffffffffffffffffffffe'
    definitions['classic-positive']=definition('classic',high_seed)
    definitions['geometric-template-mirrored']=template_extra(7,high_seed)
    cases=[case(config(cut,play,rule,definitions[cut]),definitions[cut]) for cut in CUTS for play in PLAYS for rule in RULES]
    vectors=[]
    for cut in CUTS:
        for rule in RULES:
            for t in [0,1,2400000,3000000,86400000]:
                c={**config(cut,'free',rule,definitions[cut]),'referenceTimeMs':3000000}
                vectors.append(dict(cut=cut,rule=rule,n=500,referenceTimeMs=3000000,elapsedMs=t,score=score(c,500,t)))
    extras=[extra_case(config('square','free','classic',definitions['square']),definitions['square'],'organize')]+[extra_case(config('classic','mixed','challenge',definitions['classic']),definitions['classic'],kind) for kind in ['deadline-exact','deadline-paused','deadline-late']]
    expected=dict(geometryHashes={k:d['definitionHash'] for k,d in definitions.items()},cases=[c['expected'] for c in cases],boundaries=[c['expected'] for c in extras],scores=[v['score'] for v in vectors])
    return dict(fixtureVersion=3,provenance='Independent Python Fraction oracle and hand-derived transactions; no TS/Kotlin output. Four cuts × three plays × four rules.',definitions=definitions,cases=[{k:v for k,v in c.items() if k!='expected'} for c in cases],boundaries=[{k:v for k,v in c.items() if k!='expected'} for c in extras],scoring=vectors,expected=expected)


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--write',action='store_true');args=parser.parse_args();result=build()
    if args.write:
        OUTPUT.parent.mkdir(parents=True,exist_ok=True);OUTPUT.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print('Wrote independent M3 expectations for review.')
    else:
        assert json.loads(OUTPUT.read_text())==result,'Committed v3 expectations differ';print('Independent v3 expectations verified (48 combinations; Fraction geometry, clocks, assistance and scores).')
