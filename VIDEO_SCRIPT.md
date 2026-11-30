# Demo video script (target 2:30, hard limit 3:00)

Record Chrome with Gemini Nano enabled. Before recording: press **Reset records**, open DevTools only if you want to show the console. Set Remote Config `earn_threshold` to 3 (default).

**0:00–0:20 · Problem** (show the header)
> "On-device models are fast, private and free. But nobody knows in advance which work a small model can handle. So most apps just keep everything in the cloud. Shadow Hybrid lets the on-device model prove it, one kind of work at a time, using Firebase AI Logic's hybrid inference."

**0:20–1:15 · Shadow and earn** (Summarize meeting notes)
1. Click the first sample chip ("Weekly ops sync…") → the round **Run** button. Point at the Route line: "New work runs in shadow: Gemini Nano in the browser and the cloud, at the same time."
2. Two answers appear. "I don't know which is which." Pick one. Labels reveal: on-device / cloud with latency.
3. Repeat with the second chip, then the first again (3 votes total). Vote for the on-device answer when it's good.
4. When "This kind of work now runs on-device" appears, look at the **hybrid map** on the right: the row turned On-device, win record, on-device vs cloud median latency.

**1:15–1:45 · Serve on-device + spot check**
1. Run another sample. "Now it runs with PREFER_ON_DEVICE. It says on-device, and the cloud calls avoided counter went up."
2. Click **I had to fix this**. "One bad answer, and it goes back to shadow. Earned work is never permanent."
   (Optional if time: mention every 4th request is a blind spot check.)

**1:45–2:15 · Privacy guard**
1. Click **Notes with a password and card number**. The guard highlights password, API key, card, email, phone.
2. "This runs ONLY_ON_DEVICE. The SDK can't fall back to the cloud with it." Run it. Counter "Private requests kept on-device" goes up. Point at the log: "Nothing was sent to the cloud."

**2:15–2:35 · How it's built**
> "One Firebase AI Logic SDK, three inference modes: the two ONLY modes to compare, PREFER_ON_DEVICE to serve, ONLY_ON_DEVICE to protect. App Check, Remote Config for the policy thresholds, and Firestore with anonymous auth to save each person's hybrid map. Shadow Hybrid: don't decide what runs on-device. Let it prove it."

Upload to YouTube as **Public** or **Unlisted→Public** (must be public), English. Add the link to DEVPOST.md and the Devpost form.
