# Velvet: 18+ meetups (web + Android)

One Expo / React Native / TypeScript codebase that runs as a website and as an Android app.
The backend is Supabase project **novasec-spec's Project** (`xdrvffeaefrwsvbzejoy`). Every Velvet table, function, bucket and policy is prefixed `vl_` / `vl-`, so it sits next to Hustle Hub (`hh_`) and your messenger (`nm_`) without touching them.

## Features

| Area | What's in it |
| --- | --- |
| Accounts | Email + password, 18+ gate, DOB at onboarding (the **database** rejects under-18s), profile with up to 6 photos, gender / interested-in / intentions / interests |
| Discover | Card stack with photo carousel, like / pass / super like, gender filter, boosted profiles first, "N people like you" teaser |
| Matches & chat | Mutual like creates a match, realtime 1:1 chat, read receipts, photo DMs with an 18+ blur flag, unmatch, block, report (long-press a message) |
| Video calls | Peer-to-peer WebRTC, ringing via Supabase Realtime, private signaling channel only the two callers can join, mute / camera / flip, call log in chat |
| Feed | Text + up to 6 photos, explicit flag (blurred until the viewer opts in), visibility: everyone / matches / premium, likes, comments |
| Premium (IntaSend) | M-Pesa STK push or hosted card checkout, 1 week / 1 month / 3 months. Unlimited likes (free = 25/day), see who liked you, message without a match, super likes, daily 30-min boost, incognito, premium-only posts, badge |
| v2: profiles | Pronouns, height, body type, relationship status, languages, drinking/smoking, up to 3 Q&A prompts, profile strength meter |
| v2: discovery | Filters for age range, distance (approximate location, ~1 km), verified only, online now, "available now"; "Free tonight?" status for 3 hours |
| v2: social | Notifications center (likes, matches, comments, post likes, album requests, verification/payment), "Who viewed me" (Premium), Likes-you grid, typing indicator in chat |
| v2: private album | Up to 30 private photos per verified member, shared only with matches you approve (from chat or by approving requests) |
| v2: settings | Hide online status, hide distance, who can DM you (anyone / verified / matches), location on/off, change password, delete Velvet profile |
| v2: sign-in | Google sign-in (web + Android, PKCE), branded loading/error screens instead of blank pages, first-run checklist |
| Safety | ID + selfie verification (required for photo posts, photo DMs and calls), report anything, **underage / non-consensual reports hide the content instantly**, 3 separate reporters put a profile under review, block hides both ways, admin moderation screen (reports + ID checks), community rules page |

## Layout

```
src/app/            screens (Expo Router)
  (tabs)/           discover, feed, matches (chats), me
  chat/[id]         conversation
  call/[id]         video call
  post/new, post/[id], profile/[id], premium, verify, settings, admin, guidelines
src/components/     UI kit, media with blur, report sheet, video view (web + native)
src/lib/            supabase client, auth, calls provider, WebRTC (rtc.ts web / rtc.native.ts Android)
supabase/migrations SQL for every vl_ object
supabase/functions  vl-payments (checkout + status), vl-intasend-webhook
```

## Setup checklist

1. **Database**: both migrations in `supabase/migrations/` must be applied (the second holds RLS, storage and realtime rules).
2. **Make yourself admin** after you sign up and finish onboarding:
   ```sql
   update public.vl_profiles set role = 'admin', verification_status = 'verified'
   where id = (select id from auth.users where email = 'YOUR_EMAIL');
   ```
3. **Google sign-in**: Google is already enabled on this Supabase project (Hustle Hub uses it). Add Velvet's return URLs in Supabase → Authentication → URL Configuration → Redirect URLs:
   - `https://velvet-theta-eight.vercel.app/**`
   - `velvet://**`

   Without these, Supabase sends people back to the project's Site URL (Hustle Hub) after Google login.
4. **IntaSend**: payments already work in **sandbox** using the IntaSend publishable key from Hustle Hub (a public key, set as the default in `supabase/functions/_shared/intasend.ts`). Without a secret key, M-Pesa and card both go through IntaSend's hosted checkout page. To enable direct STK push or go live, follow the rest of this step.
   **IntaSend**: get IntaSend's **written approval** first. Their restricted-business list includes pornography and sexually-oriented dating. Then, in Supabase Dashboard → Edge Functions → Secrets (or `supabase secrets set`), add:
   - `INTASEND_PUBLISHABLE_KEY`, `INTASEND_SECRET_KEY`
   - `INTASEND_WEBHOOK_CHALLENGE`: any long random string
   - `INTASEND_TEST_MODE`: `true` for sandbox, `false` for live

   In IntaSend → Webhooks, set the URL to `https://xdrvffeaefrwsvbzejoy.supabase.co/functions/v1/vl-intasend-webhook` and the same challenge string. Until the keys exist, the Premium screen shows "Payments are not switched on yet".
4. **Auth emails**: in Supabase → Authentication → URL configuration, add your web domain (and `velvet://`) to the redirect URLs so confirmation and reset links work.
5. **Better calls (recommended)**: peer-to-peer calls fail on some mobile networks without a TURN relay. Add one (for example a free-tier TURN provider) in `.env`:
   ```
   EXPO_PUBLIC_TURN_URL=turn:your.turn.host:3478,turns:your.turn.host:5349
   EXPO_PUBLIC_TURN_USERNAME=...
   EXPO_PUBLIC_TURN_CREDENTIAL=...
   ```
6. Optional: `EXPO_PUBLIC_SUPPORT_EMAIL=...` shows a takedown contact on the rules page.

## Run it

```bash
npm install
npx expo start --web          # website at http://localhost:8081
npx expo export -p web        # static site in dist/ (single-page app: rewrite all paths to /index.html)
```

### Android APK

Video calls use `react-native-webrtc`, so **Expo Go can't make calls**. Build a real APK:

```bash
# Termux / Ubuntu (local Gradle)
npx expo prebuild -p android
cd android && ./gradlew assembleRelease     # APK in android/app/build/outputs/apk/release/

# or in the cloud
npx eas-cli@latest build -p android --profile preview
```

Package name: `com.novasec.velvet`.

## Hosting the website

Don't host it on Vercel. Vercel's Acceptable Use Policy bans "obscene" content, and a violation can affect the whole account (Hustle Hub included). `dist/` is a plain static folder, so any static host that permits adult content works. Configure the host to serve `index.html` for every path.

## Notes

- Shared logins: Velvet uses the same Supabase Auth as your other apps in this project, so an existing Hustle Hub account can sign in here too (it still has to pass Velvet onboarding and the 18+ check). To fully separate users, move Velvet to its own Supabase project later. The SQL is self-contained.
- All media is in private buckets and served through 1-hour signed URLs. ID photos are in `vl-verification`, readable only by the owner and admins.
- Not built yet: push notifications, video posts, automated ID/age checks (a KYC provider), automatic CSAM hash-matching, account deletion flow.
