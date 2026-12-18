r"""
Checks DATABASE_URL and DIRECT_URL in services/api/.env without printing your password.

  python services\api\scripts\check_env.py          -> report problems
  python services\api\scripts\check_env.py --fix    -> also URL-encode the password in place
                                                       (a backup is saved as .env.bak)
"""
from pathlib import Path
from urllib.parse import quote, unquote
import re, shutil, sys

env_path = Path(__file__).resolve().parent.parent / ".env"
if not env_path.exists():
    sys.exit(f"Not found: {env_path}")

fix = "--fix" in sys.argv
lines = env_path.read_text(encoding="utf-8").splitlines()
changed = False
out = []

for line in lines:
    m = re.match(r'^\s*(DATABASE_URL|DIRECT_URL)\s*=\s*(.*)$', line)
    if not m:
        out.append(line)
        continue
    key, raw = m.group(1), m.group(2).strip()
    quoted = len(raw) >= 2 and raw[0] == raw[-1] and raw[0] in "\"'"
    url = raw[1:-1] if quoted else raw
    print(f"\n== {key}")
    problems = []

    if not url.startswith(("postgresql://", "postgres://")):
        problems.append("does not start with postgresql://")
    scheme, _, rest = url.partition("://")
    # Host starts after the LAST '@' (a password may itself contain '@').
    creds, at, hostpart = rest.rpartition("@")
    if not at:
        problems.append("no '@' found between user:password and host")
        out.append(line); [print("  -", p) for p in problems]; continue
    user, colon, pwd = creds.partition(":")

    if "[" in url or "]" in url:
        problems.append("still contains [ ] placeholder brackets ([YOUR-PASSWORD] or [REGION])")
    if " " in url:
        problems.append("contains a space")
    if creds.count("@"):
        problems.append("password contains '@' that is not encoded (should be %40)")
    raw_pwd = unquote(pwd)
    if re.search(r'[@#/?%:\[\] ]', pwd) and quote(raw_pwd, safe="") != pwd:
        problems.append("password has special characters that need URL-encoding")

    host = hostpart.split("/")[0]
    print(f"  user : {user}")
    print(f"  pass : {'*' * len(raw_pwd)} ({len(raw_pwd)} chars)")
    print(f"  host : {host}")
    if not re.fullmatch(r'[A-Za-z0-9.\-]+:\d+', host):
        problems.append(f"host '{host}' looks wrong (expected aws-0-xxx.pooler.supabase.com:PORT)")

    if problems:
        for p in problems: print("  -", p)
    else:
        print("  OK")

    if fix and colon and "[" not in url:
        enc = quote(raw_pwd, safe="")
        if enc != pwd:
            new_url = f"{scheme}://{user}:{enc}@{hostpart}"
            line = f'{key}="{new_url}"'
            changed = True
            print("  -> password URL-encoded")
    out.append(line)

if changed:
    shutil.copy(env_path, env_path.parent / ".env.bak")
    env_path.write_text("\n".join(out) + "\n", encoding="utf-8")
    print(f"\nUpdated {env_path} (backup: .env.bak)")
