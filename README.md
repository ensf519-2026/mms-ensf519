# SCSC MMS — ENSF 519 Course Extract (static site)

A standalone extract of four pages from the SCSC Membership Management System
(MMS), packaged as a **static website** so it can be shipped in a plain nginx
container.

The SvelteKit application is prerendered at build time: every route becomes a
`.html` file with the demo data already rendered into it. There is no Node,
Workers or database process at runtime.

## Pages

| Page | Route | Interactions |
| --- | --- | --- |
| Member directory | `/members` | Search, membership-status filter, pagination, sortable table, member detail links |
| Member detail | `/members/[code]` | Read-only profile view |
| Member card CSV | `/members/card-download` | Export member card data as CSV |
| Interest group management | `/interest-group/manage` | List of interest groups (read-only in the static build) |
| Interest group check-in | `/interest-group/attendance` | Today's check-in records and counters |

The app shell provides a home dashboard (`/home`), theme switching, and
trilingual UI (English / Simplified Chinese / Traditional Chinese) via Paraglide.

## Stack

- SvelteKit 2 + Svelte 5, Tailwind CSS 4 + daisyUI 5
- `@sveltejs/adapter-static` — all routes prerendered into `build/`
- Drizzle ORM over **SQLite** (`node:sqlite`), executed only while building
- Paraglide for cookie-based localization (`en`, `zh-cn`, `zh-tw`)
- nginx serving the generated files

## How the static build works

1. `src/lib/server/static-db.ts` opens an in-memory SQLite database, applies
   [schema.sql](schema.sql), and inserts the demo dataset from
   [seed-data.ts](src/lib/seed-data.ts).
2. `getD1Db()` in [db.ts](src/lib/server/db.ts) falls back to that database
   when there is no platform binding, so all existing server `load` functions
   run unchanged during prerendering.
3. SvelteKit writes one `.html` file per route, including one page per member
   (enumerated through `entries()`).
4. The directory snapshot is emitted as `build/api/static/members`, and
   [static-api.ts](src/lib/static-api.ts) answers the browser's
   `/api/members/directory` and `/api/members/search` calls from it, so
   search, filtering, sorting and pagination keep working without a server
   ([static-directory.ts](src/lib/static-directory.ts)).

Because the data is baked in at build time, the site is **read-only**: creating
members, editing groups and recording check-ins are not persisted (the forms and
endpoints that used to do that are inert in the static build).

## Getting started

Requirements: [Bun](https://bun.sh) and Node.js 22.5+ (`node:sqlite`).

```bash
bun install
bun run dev          # http://localhost:8787
```

Other commands:

```bash
bun run build        # prerender into build/ (the deployable artifact)
bun run preview      # serve the latest build locally
bun run check        # compile i18n + svelte-check
bun run test:unit    # node --test unit tests (src/lib/*.test.ts)
```

## Container image

The image builds the site and serves it with nginx (`deploy/nginx.conf`):

```bash
docker build -t <your-dockerhub-username>/web-project:v1 .
docker run -d -p 8081:80 <your-dockerhub-username>/web-project:v1
```

Then open http://localhost:8081. `/` redirects to `/home`.

Static hosting needs the `.html` fallback used by [nginx.conf](deploy/nginx.conf):

```nginx
location / {
    try_files $uri $uri.html $uri/index.html =404;
}
```

Any other static host works the same way ("pretty URLs" / extensionless paths).

## Python Selenium browser tests

The scripts in `tests/selenium/test_browser.py` use Python's `unittest` runner
and Selenium Chrome WebDriver. Install Python 3.10+ and Google Chrome first, then:

```bash
python -m venv .venv
.venv/bin/python -m pip install -r tests/selenium/requirements.txt
```

Start the app in another terminal (`bun run dev`) and run:

```bash
.venv/bin/python -m unittest discover -s tests/selenium -p "test_*.py" -v
```

Chrome opens with three-second viewing pauses at key steps. To change how the
tests run, set these environment variables (defaults shown):

| Variable | Default | Purpose |
| --- | --- | --- |
| `BASE_URL` | `http://localhost:8787` | App URL under test |
| `SELENIUM_DELAY` | `3` | Seconds to pause at key steps |
| `HEADLESS` | unset | `1` runs Chrome headless (used in CI) |

Note that group create/rename/delete is not persisted in the static build.

## CI/CD pipeline

A push to `main` triggers a chain of 7 Jenkins jobs through a GitHub webhook. Each job
has its own Jenkinsfile in [ci/](ci/) and starts the next one only if it succeeds.
Jenkins runs on its own Ubuntu EC2 server.

```
GitHub push ─► Jenkins (EC2 #1)
  J1-Build         bun install, prerender the static site into build/
  J2-Selenium      serve build/ with nginx (deploy/nginx.conf), headless Chrome tests
  J3-DockerPush    docker build + push <repo>:<tag> and :latest to Docker Hub
  J4-Terraform     infra/terraform ─► provisions EC2 #2 (app server), outputs its IP
  J5-Ansible       infra/ansible (SSH) ─► installs Docker
  J6-RunContainer  pulls the image and runs it as container "mms" (host :8787 -> nginx :80)
  J7-Kubernetes    installs k3s ─► Deployment (3 replicas) + NodePort Service on :30080
```

All 7 jobs share one workspace (`/var/lib/jenkins/workspace/mms-shared`), so later jobs
use J1's checkout and build output. J1's build number becomes the image tag, and it is
passed down the chain as the `IMAGE_TAG` parameter. From J4 on, the app server IP is
passed along too, as `APP_SERVER_IP`.

The image ([Dockerfile](Dockerfile)) is the nginx static site described above. The
interest-group Selenium test is skipped in CI because the static build is read-only.

### Jenkins server setup (one time)

1. Install Java and Jenkins, plus Node.js 22.13+ (for `node:sqlite`), bun, Python 3 with `venv`, Google Chrome,
   Docker (`sudo usermod -aG docker jenkins`), Terraform, Ansible, and
   `ansible-galaxy collection install community.docker` as the `jenkins` user.
2. Install these plugins: Git, GitHub, Pipeline, Credentials Binding, SSH Agent and
   Timestamper.
3. Add the Docker Hub, AWS and SSH credentials. Their IDs are referenced in the `ci/*.Jenkinsfile`
   files (`withCredentials` / `sshagent`). The Docker Hub repo must be public so the app
   server can pull from it without logging in.
4. Create the 7 jobs and the `MMS-CICD` view with [ci/create-jobs.sh](ci/create-jobs.sh).
   You need an API token, which you create under your Jenkins user → **Security** →
   **API Token**:

   ```bash
   JENKINS_URL=http://<jenkins-host>:8080 JENKINS_USER=<admin> JENKINS_TOKEN=<api-token> bash ci/create-jobs.sh
   ```

   Then run **J1-Build** once by hand to register its GitHub push trigger.
5. In GitHub, go to Settings → Webhooks and add `http://<jenkins-host>:8080/github-webhook/`
   with content type `application/json` and the push event.

Terraform state is stored in `$JENKINS_HOME/terraform-state/mms-ensf519`, so every
build reuses the same app server. To tear it down, run `terraform destroy` in
`infra/terraform` with that state path. After a successful build, the app is at:

- `http://<app-ip>:8787`: the Docker container
- `http://<app-ip>:30080`: the Kubernetes Service

## Demo data

The demo dataset lives in [seed-data.ts](src/lib/seed-data.ts) (5 interest
groups, 14 members, 29 attendance records, 11 receipts). Edit it there and
rebuild — it is the single source of truth for both the pages and the client
snapshot.

## Scope

This extract intentionally removes modules that are not part of the course scope:
SSO authentication, receipts/payments, activities, FSII survey responses,
projects, organizations, child members, and temporary participants.

## Original project

Extracted from the private SCSC Membership Management System repository.

changes
