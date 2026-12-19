# AgriShield V1.5

## Try the demo

Open dist/index.html directly in a browser. Use the prefilled number 0000000000 and enter the six-digit code shown on the login screen. Use sample data only.

## Upgrade from V1.3 or V1.4

Keep your existing node_modules folder. The dependencies and lockfile are unchanged. If you have local changes, back up and merge them first. Copy the complete contents of this version’s src folder into your existing src folder, including translations.json, the CSS and the new photos. Run `npm run dev` in the project folder. Use the same browser and localhost port to keep demo records.

## Try the four features

1. On the home page, move between the dashboard, crop scan and weather slides using the arrows, dots or a horizontal swipe. The slideshow advances every seven seconds. Choosing a slide pauses rotation. Select Play to resume. The slideshow starts paused for people who prefer reduced motion.
2. Switch between English, తెలుగు and हिन्दी from the header. The browser remembers the language when storage is available. Farm names, personal notes and earlier messages stay as entered. To update interface wording, edit src/translations.json. Each English key has Telugu first and Hindi second.
3. Sign in and open Overview. Under Today’s tasks, tick Check leaf spots. On a fresh demo the count changes from 1 of 3 done to 2 of 3 done. The bar fills to two thirds. The row stays in place with a green tick, crossed-out text and the original 5:00 PM time. Untick it to undo. Add task creates a record for the selected farm. Scheduled tasks appear on the selected day. The checklist updates at local midnight. Previous days remain in the activity log. Tasks do not repeat automatically.
4. Open the green robot button and choose Today’s tasks. The chatbot shows a read-only summary with a shortcut to the dashboard checkboxes. The overview, crop care checklist and activity log reflect the same saved status. Try typing “ఈరోజు పనులు” or “आज के काम” in demo mode.

## Where the features live

- src/Tasks.jsx renders the dashboard checkboxes and calculates progress.
- src/main.jsx stores the selected farm’s records in this browser and handles checkbox changes.
- src/Language.jsx and src/translations.json provide the language picker and translations.
- src/Carousel.jsx and src/Portal.jsx provide the home page and service links.
- src/Assistant.jsx provides the chatbot, including the optional API connection.
- src/features.css styles the task list, carousel and language picker.

## Ask AgriShield
Use the green robot button at the bottom right on desktop or in the header on smaller screens. Try “My soil type”, “Today's tasks”, “Scan a crop” or “Add a farm”.
Local demo replies use keyword rules and saved data. There is no generative model or image diagnosis in this ZIP. Conversations stay in memory. Switching farms, signing out, reloading or using Clear conversation resets them.

## Optional agent API for the backend team
Leave VITE_CHAT_URL unset to keep demo replies. For development, add this line to .env.local next to package.json and restart Vite, substituting your actual URL.

    VITE_CHAT_URL=http://127.0.0.1:8000/chat

Allow your frontend origin in the FastAPI server. Use HTTPS when deployed. Only signed-in chat uses this setting. The preview is a prebuilt demo. Rebuild with npm run build to change it.
The Today’s tasks shortcut stays local. Other signed-in questions create a POST with the selected language code (en, te or hi). An example request follows.

    {"message":"What is my soil type?","language":"en","farm":{"crop":"Rice","soil":"Clay loam","area_acres":4.5,"sowing_date":"2026-11-08","location":"Guntur, Andhra Pradesh"},"history":[{"role":"user","content":"Hi"},{"role":"assistant","content":"Hello"}]}

Return a successful JSON response with a nonempty string.

    {"reply":"Your saved soil type is clay loam."}

The request includes up to ten recent messages, the current question and selected field details. Photos, activity records, login details and API keys are excluded. The agent needs its own authorized source for activity, forecast or image results. Use only test data until server authentication is implemented. A failed response restores the question for retry. The timeout is 30 seconds.

## Farm forms
Use Other to enter a custom crop or soil. Earlier free-text entries remain editable. Location suggestions include example towns and existing locations. You can type any village or town. Select an activity category when adding observations and tasks. Use the farm dropdown to switch the selected field on a service page.

## New project
Open dist/index.html in a browser for an offline demo without installing dependencies.
For development, open AgriShield in VS Code, use Node 24 and run `npm ci` once in a fresh folder, then `npm run dev`.
Visit the localhost address Vite displays. `npm run build` regenerates dist/index.html.

## Login demo
1. Choose Farmer login, Open dashboard, or a service.
2. Keep 0000000000 as the demonstration number. Click Get demo OTP.
3. Type the code displayed on screen and click Verify & sign in. New code replaces the previous one.
4. The selected service opens directly. Sign out at the bottom of the sidebar (open Menu on mobile).

The demo uses no SMS, remote login, CAPTCHA or real account. Never enter personal data.
A sessionStorage flag keeps the demo open on reload when available. Sign-out closes the camera and clears the current tab's flag. All demo users share browser-local farm records and there is no access control. File URL storage support varies. This independent project has no government affiliation.

## Interaction
Hover over the service cards and Farmer services menu. On touchscreens, tap any card directly.
Hover, tab to or tap a forecast day for conditions. The header bell opens weather alerts.
Use My farms to add and switch fields. Only the original demo field has sample weather, scan examples and care suggestions.
Tasks and observations use the V1.1 localStorage key agrishield-demo-v1 on the same browser and origin.
Crop scan accepts photos via the camera or upload. Use localhost on a laptop or HTTPS when hosting for phones. Photos stay in memory. Only observation text persists.

## FastAPI handoff
Portal.jsx contains the demonstration login. Replace its local code generator and session flag with server-managed OTP issuance, verification, session validation and logout before deployment.
Agree on the API contract with the backend team. Authorize requests for each farm on the server. Move local records into authenticated storage. Connect forecasts and crop care to field-specific results. Send photos for analysis only with consent. The example scan has no connection to the user's photo.
