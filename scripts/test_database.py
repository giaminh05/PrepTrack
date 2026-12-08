"""Run PrepTrack migrations and transaction tests against an isolated PostgreSQL 17."""

import argparse
from pathlib import Path
import subprocess
import time
import uuid


ROOT = Path(__file__).resolve().parent.parent
IMAGE = "postgres:17-alpine@sha256:cc4e2396139bef278ab10859a6c70354cdf388d845381a01ca0aadce12f104c0"


def run(*command, **options):
    return subprocess.run(command, check=True, text=True, **options)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--container", help="Use a known disposable PostgreSQL test container")
    parser.add_argument("tests", nargs="*", help="SQL test filenames under supabase/tests")
    args = parser.parse_args()
    container = args.container or f"preptrack-test-{uuid.uuid4().hex[:10]}"
    database = f"prep_{uuid.uuid4().hex[:12]}"
    try:
        if not args.container:
            run("docker", "run", "--rm", "-d", "--name", container, "-e",
                "POSTGRES_HOST_AUTH_METHOD=trust", IMAGE, stdout=subprocess.DEVNULL)
        for attempt in range(30):
            probe = subprocess.run(("docker", "exec", container, "pg_isready", "-U", "postgres"),
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if probe.returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError("The isolated PostgreSQL container did not become ready.")
        run("docker", "exec", container, "createdb", "-U", "postgres", database)
        def sql(content):
            return run("docker", "exec", "-i", container, "psql", "-q", "-v",
                       "ON_ERROR_STOP=1", "-U", "postgres", "-d", database, input=content)
        sql("""DO $$ BEGIN
          if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
          if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
          if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
        END $$;""")
        for migration in sorted((ROOT / "supabase/migrations").glob("*.sql")):
            sql(migration.read_text(encoding="utf-8"))
        tests_dir = ROOT / "supabase/tests"
        tests = [tests_dir / name for name in args.tests] if args.tests else sorted(tests_dir.glob("*.sql"))
        for test in tests:
            sql(test.read_text(encoding="utf-8"))
            print(f"PASS {test.name}", flush=True)
    finally:
        if args.container:
            subprocess.run(("docker", "exec", container, "dropdb", "--if-exists",
                            "-U", "postgres", database), stdout=subprocess.DEVNULL)
        else:
            subprocess.run(("docker", "stop", container), stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL)


if __name__ == "__main__":
    main()
