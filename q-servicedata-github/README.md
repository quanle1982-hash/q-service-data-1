# Q-Servicedata

Service data web app: projects, equipment, customers and documents.

| Part | Where it runs |
|---|---|
| Pages | GitHub Pages |
| Login, approval, database | Google Firebase (free Spark plan) |
| Documents, master Excel file | The admin's Google Drive |

**Never upload customer data, Excel lists or backup files to this repository.** It is public.

## Step 1. Create the Firebase project
1. Open https://console.firebase.google.com and sign in with the admin account (the email in `config.js`).
2. Create a project, for example `q-servicedata`. Google Analytics is not needed.

## Step 2. Turn on login and the database
1. **Authentication** > Get started > Sign-in method > **Google** > Enable > choose your support email > Save.
2. **Authentication** > Settings > **Authorized domains** > Add domain > `YOUR-GITHUB-NAME.github.io`
3. **Firestore Database** > Create database > Standard edition > choose a location near you > **Production mode** > Create. The location cannot be changed later.
4. Firestore Database > **Rules** > delete the text there > paste all of `firestore.rules` > **Publish**. Do this before you add any data.

## Step 3. Turn on Google Drive
1. Open https://console.cloud.google.com/apis/library/drive.googleapis.com
2. Choose the same project at the top, then click **Enable**.
3. Open https://console.cloud.google.com/auth/audience . If the status is **Testing**, add the admin email under **Test users**.

## Step 4. Fill in config.js
1. In Firebase: Project settings (gear) > General > Your apps > Web app (`</>`) > register the app. Do not select Firebase Hosting.
2. Copy the values of `firebaseConfig` into `config.js`. Replace every `PASTE_HERE`.

These values are not passwords. The rules from step 2 protect the data.

## Step 5. Put it on GitHub
1. Create a **public** repository, for example `q-servicedata`. (A private repository needs a paid GitHub plan for Pages.)
2. **Add file** > **Upload files** > drag in all files of this folder > **Commit changes**.
3. **Settings** > **Pages** > Source: *Deploy from a branch* > Branch: `main`, folder `/ (root)` > **Save**.
4. After a few minutes the app is at `https://YOUR-GITHUB-NAME.github.io/q-servicedata/`

## Step 6. First start (admin)
1. Open the link and sign in with the admin account.
2. Settings > **Load data file** > choose the data file. A file from the Claude app only adds what is missing. A backup file replaces records with the same number.
3. Click **Connect to database** at the bottom right. Google shows "Google hasn't verified this app", because this is your own app: Advanced > Go to the app > tick the Google Drive box > Continue.
4. Google Drive box > **Change folder** > choose your folder. The scan starts by itself.

## Step 7. Check the access rules
1. Sign in with a second Google account that is not the admin.
2. You must see "Request access" and no data.
3. Approve it as admin (Settings > Users). It can then search, add and upload, but has no delete buttons.

## Service reports
- **Generate service report** makes a PDF from visit notes and photos. Drafts are private to the person who writes them.
- The wording is checked by the writing AI built into Chrome (version 148 or newer, on a computer). It is free and the text stays on that computer. Each user turns it on once. It needs about 22 GB of free disk space and 16 GB of memory, or a graphics card with more than 4 GB. Users can always skip the check.
- Finished PDFs go to the Google Drive folder *Service report*. Its id is `REPORTS` in `projects.js` and `FOLDER` in `access.js`.
- Approving a user also lets that person view this folder; removing the user stops it. Google Drive must be connected at that moment.
- After every update, publish `firestore.rules` again (step 2.4), or drafts cannot be saved.

## Good to know
- The Google Drive connection lasts about one hour. Click **Connect to database** again when the button shows. The rest of the app keeps working.
- The free Firebase plan allows 50,000 reads and 20,000 writes a day.
- Data from the Claude app comes by itself: when the admin has the website open and connected, it reads the Claude app's master file in the same Google Drive folder, every 5 minutes at most. Values typed here stay until the same value is changed in the Claude app. Deletions are not copied. A backup is saved in the folder before the first time.
- Use Settings > **Back up data** often. Logos and picture previews are not in the backup.
- To change the admin, change the email in `config.js` **and** in `firestore.rules`, then publish the rules again.
