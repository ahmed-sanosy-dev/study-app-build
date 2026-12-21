import sys, re
def norm(t):
    t = re.sub(r'[\u064B-\u0652\u0670\u0640]', '', t)
    t = re.sub(r'[أإآٱ]', 'ا', t)
    t = t.replace('ى','ي').replace('ة','ه')
    t = re.sub(r'[«»"\'`،؛؟.,:!()\[\]{}<>/\\|ـ-]', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()
def lev(a,b):
    if not a: return len(b)
    if not b: return len(a)
    prev=list(range(len(b)+1))
    for i,ca in enumerate(a,1):
        cur=[i]
        for j,cb in enumerate(b,1):
            cur.append(min(prev[j]+1,cur[j-1]+1,prev[j-1]+(ca!=cb)))
        prev=cur
    return prev[-1]
hyp=norm(open(sys.argv[1]).read()); ref=norm(open(sys.argv[2]).read())
hc=hyp.replace(' ',''); rc=ref.replace(' ','')
print(f"{(lev(hc,rc)/max(1,len(rc))*100):.1f} {(lev(hyp.split(),ref.split())/max(1,len(ref.split()))*100):.1f}")
