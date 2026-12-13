# Sunken Pass · production review

These are Chromium captures of the optimized Next.js build. The intro captures use paused frames of the shipped CSS animation. The portrait of Kairo is a viewport crop. All gameplay and reward amounts below are from offline practice with fixed public clues. The wallet chooser precedes any authorization.

| Opening                                 | Expedition                                                                 |
| --------------------------------------- | -------------------------------------------------------------------------- |
| ![Opening](screens/opening.png)         | ![Zama credit](screens/zama.png)                                           |
| ![Main menu](screens/menu.png)          | ![Kairo](screens/protagonist.png)                                          |
| ![Village](screens/tutorial.png)        | ![Village departure](screens/village.png)                                  |
| ![Trap](screens/trap.png)               | ![Trail choices](screens/choice2.png)                                      |
| ![Guardian](screens/guardian.png)       | ![Runes](screens/choice3.png)                                              |
| ![Mobile landscape](screens/mobile.png) | ![Scanner](screens/scanner.png)                                            |
| ![Shrines](screens/shrine.png)          | ![Search](screens/choice6.png)                                             |
| ![Extraction](screens/extraction.png)   | ![Practice result](screens/result.png)                                     |
| ![Connection](screens/wallet.png)       | ![Mobile chooser on an intercepted HTTPS origin](screens/wallet-https.png) |

## Browser results

The route passed in Chromium with a 1120×610 menu, 390×844 rotate prompt and 740×360 gameplay viewport. The walkthrough selected each graphics setting, returned to Auto, used the touch stick and action button, completed the route with keyboard input, checked the missing-wallet message and initialized the web SDK. A forced WebGL loss displayed the reload prompt and restoring the context dismissed it. A short sample of twelve requestAnimationFrame callbacks at the village yielded 20.51 callbacks/s with SwiftShader. This measures callback timing under software rendering. Hardware FPS, sustained thermal load, battery use, physical multitouch and phone wallet compatibility are unmeasured.

A separate test served production files through Playwright interception at an HTTPS test origin. Both desktop and mobile emulations used synthetic EIP-1193 responses, including a 4001 rejection. After granting test account access the client requested chain 11155111, read runtime code and stopped on a deliberate mismatch. No transaction or signature requests were sent. The mobile link target was checked without launching MetaMask. This test does not validate TLS at Vercel, wallet installation or a genuine signer.

## Remaining release checks

Use a Vercel preview to exercise wallet injection and the mobile deep link, mobile isolation headers, a read-only profile with authorized decryption and reconnect. A separately approved live tutorial with an eligible account is needed for browser input encryption, fee approvals, interrupted confirmations, both private clues and final permanent progression. The earlier live results in [Phase 2C](PHASE_2C.md) used Node.
