
## Deploy

- Merge to `main` → **Deploy POSSA** builds Ayn and puts it on **staging**: http://144.91.103.111:9090 (site `MyPOS-admin-staging`).
- Production: Actions → **Deploy POSSA** → **Run workflow** → `production` (site `MyPOS-admin`, later https://adminpos.wateeq.com).
- Secrets (repo settings → Secrets → Actions): `DEPLOY_SSH_KEY`, `DEPLOY_HOST_STAGING`, `DEPLOY_HOST_PRODUCTION`, `DEPLOY_USER`, `DEPLOY_PORT`.
- The server runs `C:\Project\POS\bin\deploy-admin.ps1` (shipped by MyPosAPI deploys); it switches back automatically if the new version does not answer.
