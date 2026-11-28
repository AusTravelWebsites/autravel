#!/usr/bin/env python3
"""Climate normals (1991-2020) for destinations from NASA POWER DAILY data. Replaces import-climate-nasa.mjs.

Why (1 Nov 2026): import-climate-nasa.mjs used POWER's *climatology* endpoint, whose monthly T2M_MAX / T2M_MIN are
the period's extreme maximum / minimum, not the mean daily max / min. 121 of 163 destinations ended up showing
e.g. Barossa Valley "average" January highs of 47.5 C and Hobart 34.8 C (real ~29 C / ~22 C), and its rain-days and
sunny-days were rough proxies. This script averages the actual daily values:
  temp_max_mean / temp_min_mean  mean of daily T2M_MAX / T2M_MIN for the month across 1991-2020
  rain_mm                        mean monthly total of PRECTOTCORR
  rain_days                      mean count of days with >= 1 mm
  sunny_days                     mean count of days with all-sky / clear-sky irradiance >= 0.5 (calibrated against
                                 the Open-Meteo ">= 6 h sunshine" figures: Byron Bay 330 vs 339 a year, Mudgee 331 vs 330)
Checked against Open-Meteo-derived rows (Byron Bay, Mudgee, Tiwi Islands): mean max within ~1.6 C, rain within ~15%.

  python3 -I scripts/import-climate-nasa-daily.py --implausible   re-import rows whose max-min range exceeds 16 C
  python3 -I scripts/import-climate-nasa-daily.py --missing       destinations with no climate rows
  add --dry-run to print without writing. Writes are one transaction per destination (delete + 12 inserts).
"""
import collections, json, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ENV = '/var/www/autravel/.env.local'
DB = next(l.split('=', 1)[1].strip() for l in open(ENV) if l.startswith('DATABASE_URL='))
UA = 'autravel-climate/1.0 (info@seoempire.com.au)'
URL = ('https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MAX,T2M_MIN,PRECTOTCORR,ALLSKY_SFC_SW_DWN,'
       'CLRSKY_SFC_SW_DWN&community=RE&longitude={lng}&latitude={lat}&start=19910101&end=20201231&format=JSON')
SUN_THR = 0.5

def psql(sql, json_out=False):
    r = subprocess.run(['psql', DB, '-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1'], input=sql, capture_output=True, text=True, timeout=120)
    if r.returncode: raise RuntimeError(r.stderr[-400:])
    return json.loads(r.stdout.strip() or 'null') if json_out else r.stdout

def fetch(lat, lng):
    for i in range(5):
        try:
            d = json.load(urllib.request.urlopen(urllib.request.Request(URL.format(lat=lat, lng=lng), headers={'User-Agent': UA}), timeout=240))
            return d['properties']['parameter']
        except Exception:
            time.sleep(10 * (i + 1))
    return None

def monthly(p):
    mx, mn, pr, al, cl = p['T2M_MAX'], p['T2M_MIN'], p['PRECTOTCORR'], p['ALLSKY_SFC_SW_DWN'], p['CLRSKY_SFC_SW_DWN']
    acc = collections.defaultdict(lambda: {'mx': [], 'mn': []}); ym = collections.defaultdict(lambda: {'rain': 0.0, 'rd': 0, 'sun': 0})
    for k in mx:
        y, m = k[:4], int(k[4:6])
        if mx[k] > -900 and mn[k] > -900: acc[m]['mx'].append(mx[k]); acc[m]['mn'].append(mn[k])
        r = pr[k] if pr[k] > -900 else 0.0
        ym[(y, m)]['rain'] += r; ym[(y, m)]['rd'] += r >= 1.0
        if al[k] > -900 and cl[k] > 0: ym[(y, m)]['sun'] += (al[k] / cl[k]) >= SUN_THR
    rows = []
    for m in range(1, 13):
        ys = [v for (y, mm), v in ym.items() if mm == m]; n = len(ys)
        if not acc[m]['mx'] or not n: return None
        rows.append((m, round(sum(acc[m]['mx']) / len(acc[m]['mx']), 2), round(sum(acc[m]['mn']) / len(acc[m]['mn']), 2),
                     round(sum(v['rain'] for v in ys) / n, 1), round(sum(v['rd'] for v in ys) / n, 1), round(sum(v['sun'] for v in ys) / n, 1), n))
    return rows

def main():
    dry = '--dry-run' in sys.argv
    if '--implausible' in sys.argv:
        where = "d.id IN (SELECT destination_id FROM autravel.destination_climate GROUP BY 1 HAVING max(temp_max_mean - temp_min_mean) > 16)"
    elif '--missing' in sys.argv:
        where = "NOT EXISTS (SELECT 1 FROM autravel.destination_climate c WHERE c.destination_id = d.id)"
    else:
        sys.exit(__doc__)
    dests = psql(f"SELECT json_agg(x) FROM (SELECT d.id, d.state_code, d.slug, d.lat::float lat, d.lng::float lng FROM autravel.destinations d "
                 f"WHERE d.active AND d.lat IS NOT NULL AND d.lng IS NOT NULL AND {where} ORDER BY d.state_code, d.slug) x", True) or []
    print(len(dests), 'destinations', flush=True)
    def one(d):
        p = fetch(round(d['lat'], 4), round(d['lng'], 4))
        rows = monthly(p) if p else None
        if not rows: return d, 'no data'
        rng = max(r[1] - r[2] for r in rows)
        if rng > 22: return d, f'still implausible (range {rng:.1f})'   # real arid-zone means reach ~18 C; the extremes bug gave 30-43
        if dry: return d, 'dry ' + ' '.join(f'{r[0]}:{r[1]:.1f}/{r[2]:.1f}' for r in rows[::3])
        vals = ',\n'.join(f"('{d['id']}', {r[0]}, {r[1]}, {r[2]}, {r[3]}, {r[4]}, {r[5]}, {r[6]})" for r in rows)
        psql(f"BEGIN; DELETE FROM autravel.destination_climate WHERE destination_id = '{d['id']}';\n"
             f"INSERT INTO autravel.destination_climate (destination_id, month, temp_max_mean, temp_min_mean, rain_mm, rain_days, sunny_days, sample_years) VALUES\n{vals};\nCOMMIT;")
        return d, f"ok Jan {rows[0][1]:.1f}/{rows[0][2]:.1f} Jul {rows[6][1]:.1f}/{rows[6][2]:.1f}"
    with ThreadPoolExecutor(3) as ex:
        for d, res in ex.map(one, dests):
            print(d['state_code'], d['slug'], res, flush=True)

if __name__ == '__main__':
    main()
