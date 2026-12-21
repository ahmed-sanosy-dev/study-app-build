import json

prod = open('prodcols2.txt').read().strip()
loc = open('localcols.txt').read().strip()


def parse(s):
    d = {}
    for row in s.split('@'):
        parts = row.split('~')
        if len(parts) < 5:
            continue
        t, c, ty, n = parts[0], parts[1], parts[2], parts[3]
        de = '~'.join(parts[4:])
        d[f"{t}.{c}"] = (ty, n, de)
    return d


P, L = parse(prod), parse(loc)
op = sorted(k for k in P if k not in L)
ol = sorted(k for k in L if k not in P)
ch = sorted(k for k in P if k in L and P[k] != L[k])
print("prod cols:", len(P), "local cols:", len(L))
print("\nONLY IN PROD (%d):" % len(op))
for k in op:
    print("   ", k, P[k])
print("\nONLY IN LOCAL (%d):" % len(ol))
for k in ol:
    print("   ", k, L[k])
print("\nCHANGED (%d):" % len(ch))
for k in ch:
    print("   ", k, "prod", P[k], "local", L[k])
