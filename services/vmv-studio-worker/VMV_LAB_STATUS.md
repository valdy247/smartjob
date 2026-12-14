# VMV Viral — laboratory 2D / 2.5D

## Objective
User submits a file containing 50 scripts; agent produces distinct videos one by one, with purposeful camera tracking, original scenery and elements, narration and private quality review. No publishing. No new 3D pipeline. Reuse the approved 2D rig and existing media library. Visual references: hair/ocean original and user-supplied screen recordings, including everyday cartoon, scientific cutaways and 2.5D depth. Do not force scene backgrounds to change if continuity calls for the same location.

## Comparison protocol
The 20-second electricity fixture is a technical visual test, not an approved collection narration. Same scene timing, narrative intent and camera goals across all methods. The luminous signal is a visual metaphor for energy transfer, not an electron physically moving at that speed.
- A: existing vector engine + stronger director model, actual end-to-end rendered clips.
- B: original image for each shot + ModelsLab image-to-video.
- C: vector shots with generated backgrounds or targeted image-to-video where useful.
Record actual wall time, model, provider requests and charges (unknown if unavailable), retries, output duration, and review of actual frames plus motion. Score fidelity 25%, visual art 20%, motion 20%, continuity 20%, composition 15%. No blockers and score >=80 required for automatic candidate acceptance; owner approval remains separate.

## Progress as of 2026-12-14
25/100 earned: brief 10, isolated branch 5, comparison protocol and simulated adapter checks 10. Remaining: real A 15; real B 15; real C 15; private integration with live queue and import 15; three complete distinct videos and recovery test 15. No visual proof claimed yet. The adapter is a prototype, not integrated into the production worker. Mock tests were executed in JS before committing; repository tests added but CI not yet verified.
 
## Provider access
Render lists MODELSLAB_API_KEY and OPENAI_API_KEY by name. Never expose values. This establishes configuration only, not entitlement or quota. ModelsLab v7 documentation: https://modelslab.com/image-to-video-api ; submit image-to-video and poll fetch by returned ID. Check the account's actual supported model, cost, output duration and aspect ratio first. No paid request made by the lab yet. The prototype requires an explicitly reserved budget and durable receipt; before live use wire this to atomic budget and storage operations. A successful HTTP status is not enough to accept a clip. Validate the downloaded media and treat uncertain submit results as unresolved; never blindly regenerate. No new GPU, service subscription, public video, production deployment or change to existing queue authorized by this isolated prototype.

## Next test
Render A with the original vector engine and a real model-generated shot plan (whole-script continuity, not isolated sentence prompts). Generate and compare B and C with the same original inputs using a small, explicitly limited budget and actual entitlement. Add the private laboratory UI only after adapters execute successfully, with real progress per scene and clear failed or awaiting states. Do not count these milestones until measured artifacts exist.
