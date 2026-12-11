"""Run PrepTrack migrations and transaction tests against an isolated PostgreSQL 17."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
from threading import Barrier
import time
import uuid


ROOT = Path(__file__).resolve().parent.parent
IMAGE = "postgres:17-alpine@sha256:cc4e2396139bef278ab10859a6c70354cdf388d845381a01ca0aadce12f104c0"


def run(*command, **options):
    return subprocess.run(command, check=True, text=True, **options)


def check_delivery_race(sql):
    actor = str(uuid.uuid4())
    sql(f"""insert into prep.members values ('{actor}','Race fixture','manager',array['norcross','duluth'],true);
      select prep.bin_id('norcross','norcross-front','frozen-bananas-bag');
      select prep.bin_id('duluth','duluth-front','frozen-bananas-bag');
      update prep.stock set quantity=case store_id when 'norcross' then 5 else 1 end where item_id='frozen-bananas-bag';""",
        capture=True)
    for same_id in (True, False):
        prepared = sql(f"""with created as (
          select (public.preptrack_command('{actor}',gen_random_uuid(),'create_trip',jsonb_build_object(
            'courierId','{actor}','lines',jsonb_build_array(jsonb_build_object(
              'stockId',id,'destinationAreaId','duluth-front','quantity','{{"value":"2","unitId":"bag"}}'::jsonb
            )))) #>> '{{value,id}}')::uuid as trip_id
          from prep.stock where store_id='norcross' and item_id='frozen-bananas-bag'
        ) select trip_id from created;""", capture=True)
        trip = str(uuid.UUID(prepared.stdout.strip()))
        ids = [uuid.uuid4(), uuid.uuid4()]
        if same_id:
            ids[1] = ids[0]
        ready = Barrier(2)

        def submit(request_id):
            ready.wait(timeout=5)
            return sql(f"""select public.preptrack_command('{actor}','{request_id}','record_delivery',
              jsonb_build_object('tripId','{trip}','actualLines',jsonb_build_array(
                jsonb_build_object('lineId',id,'quantity','{{"value":"2","unitId":"bag"}}'::jsonb))))
              from prep.trip_lines where trip_id='{trip}';""", capture=True, check=False)

        with ThreadPoolExecutor(max_workers=2) as worker:
            replies = list(worker.map(submit, ids))
        accepted = [json.loads(reply.stdout) for reply in replies if reply.returncode == 0]
        assert len(accepted) == (2 if same_id else 1), [(reply.returncode, reply.stderr) for reply in replies]
        assert all(reply == accepted[0] for reply in accepted)
        assert accepted[0]["value"] == {"id": trip, "state": "delivered"}
        assert all(reply.returncode == 0 or "P0002" in reply.stderr for reply in replies)
        postings = sql(f"""select count(*) from prep.movements m join prep.commands c on c.id=m.operation_id
          where c.action='record_delivery' and c.payload->>'tripId'='{trip}';""", capture=True)
        assert postings.stdout.strip() == "2", "exactly one debit and one credit per trip"

    final = sql("""select string_agg(store_id || ':' || trim_scale(quantity)::text,',' order by store_id)
      from prep.stock where item_id='frozen-bananas-bag';""", capture=True)
    assert final.stdout.strip() == "duluth:5,norcross:1", "both deliveries posted once"
    print("PASS concurrent delivery retries", flush=True)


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
        # The image starts a socket-only server while it initializes the database.
        # For a new container, wait for the final server's TCP listener.
        probe_host = () if args.container else ("-h", "127.0.0.1")
        for attempt in range(30):
            probe = subprocess.run(("docker", "exec", container, "pg_isready", "-U", "postgres", *probe_host),
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if probe.returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError("The isolated PostgreSQL container did not become ready.")
        run("docker", "exec", container, "createdb", "-U", "postgres", database)
        def sql(content, *, capture=False, check=True):
            return subprocess.run(
                ("docker", "exec", "-i", container, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1",
                 "-v", "VERBOSITY=verbose", "-U", "postgres", "-d", database),
                input=content, text=True, check=check, capture_output=capture, timeout=30,
            )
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
        if not args.tests:
            check_delivery_race(sql)
    finally:
        if args.container:
            subprocess.run(("docker", "exec", container, "dropdb", "--if-exists",
                            "-U", "postgres", database), stdout=subprocess.DEVNULL)
        else:
            subprocess.run(("docker", "stop", container), stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL)


if __name__ == "__main__":
    main()
