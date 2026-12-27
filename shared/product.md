# Product

Filled in once by `setup`. Every stage treats this as fixed.

- **Name:** Clipterval, chosen by the user on 25 December 2026. The repository is still called ClipLoop.
- **What it does:** Records short video clips automatically at set intervals, so creators can film long activities without filling their phone or editing one huge file.
- **Who it is for:** Content creators filming long activities such as yoga classes, podcasts and events. Today they record everything and are left with massive unedited files and a full phone.
- **Business model:** Freemium. 10 free minutes a month, counting only recorded clip time and not the gaps between clips. After that, pay for extra hours or a sign-up package, or watch ads to earn more minutes. Starting amounts and prices for testing are in the [benchmark](../stages/01-shape/output/mvp-benchmark.md).
- **Accounts, server, sync:** User accounts and a server are in the first version, by the user's decision. Videos stay on the phone. The server holds only the account, minutes and purchases.
- **Look:** Minimalist, distraction-free and high contrast, readable outdoors or across a yoga studio. Soft rounded cards, intuitive icons, clean type. Warm palette like the pet camera reference below, chosen by the user on 25 December 2026: cream, warm charcoal and sage, in light and dark. Coral red marks recording and nothing else. Albums follow the camera roll reference, with stacked covers and mixed-width tiles instead of an even grid. Exact values are in the design. No disliked app was named. References:
  - [Pet camera app](https://dribbble.com/shots/26125776-Pet-Camera-Mobile-iOS-App-Design): seen in the user's screenshots.
    - Colors: warm cream `#F0E6DA`, charcoal `#444444`, sage green `#6D9A84`. Fonts: Days One for headings, Inter for text.
    - Layout: full-screen camera image with small round buttons on top and two large pill buttons at the bottom. Clips are a list of rounded cards, each with time and length on the left and a thumbnail on the right. A pill switch changes between two views.
    - Watch out: white text on that sage is about 3.2:1, too low for small text and for the high contrast the user asked for.
  - [Camera roll concept](https://dribbble.com/shots/25647570-Camera-Roll-concept-Day-1-31): seen in the user's screenshots.
    - Colors, measured from the image so approximate: near-white screens `#FAFAFA`, warm near-black control panels `#1B1213`, yellow `#FED240` for the selected item and focus marks, pale gray icon chips `#EBECE7`, and a small blue count tag. The strong orange-red (about `#D94322`) is in the photos, not the interface. No font names were shown.
    - Layout: camera image in a large rounded frame, with a dark translucent strip of small tools over its lower edge and a separate dark panel below for last shot, shutter and camera flip. The gallery is a tight grid of rounded thumbnails in mixed widths, under a large album card, with a floating filter bar (Month, Years, All) at the bottom.
    - Watch out: its designer calls it a creative exploration, "not a final UX solution". Labels and tool icons are very small, and the floating bar covers thumbnails.
  - [AI drone camera app](https://dribbble.com/shots/27852530-AI-Drone-Camera-Mobile-App-UI-UX): seen in the user's image.
    - Colors: very light gray screens, white cards, solid black for main buttons and selected tabs, and a small orange "Active" tag. No color values or font names were shown.
    - Layout, setup: camera preview on top, option cards, then labeled sliders with the value on the right, and a full-width black "Start" button at the bottom.
    - Layout, gallery: equal two-column grid of rounded cards, each with a thumbnail, play button, title and length, under a row of filter tabs.
    - Layout, camera: full-screen image with solid white round buttons along the edges.
    - Watch out: many controls sit on the camera image, against the minimal clutter the user asked for. Each slider has its own color, against the single accent. Gray secondary text is small and light.
- **App ID (iOS bundle ID and Android package):** Not chosen yet. Ask the user; 06-release cannot run without it.
- **Store accounts:** A free Expo account since 26 December 2026. No Apple Developer or Google Play Console account yet. The user is working through [accounts-checklist.pdf](../setup/accounts-checklist.pdf).
- **Test devices:** the user's Honor X9d (Android). For iPhone, a friend's Mac, not known yet which.

## The user's first feature list

Recorded as given, as raw input for `mvp`. The scope is decided in [01-shape](../stages/01-shape/CONTEXT.md), not here.

1. **Interval recorder setup:** settings for clip duration (such as 15 seconds) and interval gap (such as 5 minutes), estimated total clips and storage saved, and a large "Start Session" button.
2. **Active recording:** clean viewfinder, a countdown to the next clip or a "Recording Clip 3 of Session" pill, and a floating Stop / Pause bar at the bottom.
3. **Session gallery and export:** grid of the session's clips with timestamps, previews, multi-select and "Select All". Main action "Download Selected to Device Gallery", second action "Export All as Stitched Reel".

## Open questions

- Clipterval had no matches in a web search on 25 December 2026. Both stores and a trademark register still need checking by hand.
