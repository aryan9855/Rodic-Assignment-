# Free deployment services

The Render web service runs the API and React app. Render's free web service can sleep, so the SLA scheduler runs separately on an always-on Oracle Cloud VM. Neon stores the database. In-app notifications work without an email provider; Resend email delivery is optional and disabled by default.

Attachments use the application's local filesystem. Files on Render's free service are ephemeral and can be lost when the service restarts or redeploys. The app's upload/download routes retain their authentication and contractor/internal-attachment authorization checks.

## Enable email with Resend (optional)

1. Create a Resend API key and verify the sender domain/address in Resend.
2. Set `ENABLE_EMAIL_NOTIFICATIONS=true`, `RESEND_API_KEY`, and `RESEND_FROM_EMAIL` in Render and in the Oracle scheduler environment. The email integration queues a separate email for every in-app notification and retries transient failures up to five times.
3. Ensure account email addresses in the app are real, deliverable addresses. Seed/demo addresses may not accept mail. Leave `ENABLE_EMAIL_NOTIFICATIONS=false` to use in-app notifications only.

The database migration adds retry state to the existing notification outbox. Render runs migrations at startup.

## Run the SLA scheduler on Oracle Cloud

1. Create an Ubuntu VM in Oracle Cloud Always Free, if an eligible VM is available in your region.
2. Install Git and Node.js 20 or newer. Clone this repository to `/opt/rodic-assignment`, then run `npm ci --include=dev` and `npm run build`.
3. Create `/etc/rodic/rodic.env` with these values. Use the same Neon database and demo-clock setting as Render. Set a strong private `JWT_SECRET`; the scheduler loads the app module, which initializes JWT authentication.

   ```dotenv
   NODE_ENV=production
   DATABASE_URL=<Neon pooled connection string>
   DATABASE_SSL=true
   DEV_MODE=false
   ENABLE_TEST_CLOCK=true
   ENABLE_EMAIL_NOTIFICATIONS=false
   JWT_SECRET=<strong random secret>
   ```

4. Create the scheduler user and install the app under the path used by the unit:

   ```bash
   sudo useradd --system --create-home --shell /usr/sbin/nologin rodic
   sudo mkdir -p /opt/rodic-assignment /etc/rodic
   sudo chown rodic:rodic /opt/rodic-assignment
   sudo -u rodic git clone <your-repository-url> /opt/rodic-assignment
   sudo -u rodic bash -lc 'cd /opt/rodic-assignment && npm ci --include=dev && npm run build'
   ```

   Create `/etc/rodic/rodic.env` with the values above, then restrict access (`sudo chown root:rodic /etc/rodic/rodic.env && sudo chmod 640 /etc/rodic/rodic.env`). Copy `deploy/oracle/rodic-scheduler.service` to `/etc/systemd/system/rodic-scheduler.service`. If your Node binary or application path differs, update `ExecStart` and `WorkingDirectory`.
5. Start and enable the scheduler:

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now rodic-scheduler
   sudo systemctl status rodic-scheduler
   sudo journalctl -u rodic-scheduler -f
   ```

6. Change Render's start command to `npm run migrate && npm run check-env && npm run start:prod:backend`. This repository's Blueprint already contains that setting, so push the change and let Render redeploy.

After future code changes, pull the new commit on the VM, rebuild, and restart `rodic-scheduler`.

The scheduler processes SLA escalations and queued emails every five seconds. Keep `ENABLE_TEST_CLOCK=true` only while the shared Neon database contains disposable demo data; changing the clock affects all users and the scheduler.
