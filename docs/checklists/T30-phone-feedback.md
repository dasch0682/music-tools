# Phone checklist: in-app feedback (T30)

Phone browsers cannot be driven from CI, so these checks are run by hand on a real Android phone
(Chrome) and a real iPhone (Safari). Write the results (phone model, OS and browser version,
numbers) in a comment on issue #86 or the PR. Anything not tested stays marked "unknown".

Use the published app (or a preview build served over HTTPS).

## A. Open the form and send the link (both phones)

1. Open the app, pass the language screens, open **All tools**, pick a tool tab.
2. Open the top-bar menu and tap **Send feedback**. The form opens above the tool. Close it, then open
   **Settings**, then **Help and feedback**, and tap **Send feedback** there: the form opens again, empty.
3. Choose a category, write a short text. The preview (English) shows the text, a context block
   (screen and tab, versions, language, browser, viewport) and, if ticked, the settings snapshot.
   Untick the snapshot: the preview loses that block.
4. Tap **Open a pre-filled GitHub issue**. GitHub opens in a new tab with title, body and
   (if applied) label `feedback` filled in. Submit a real issue as the repo owner.
5. Record: did the new tab open without a popup warning? Did the body match the preview?

## B. The `labels` parameter for a user without write access

1. Open the same link while signed in as a GitHub user who has no write access to the repo (or a
   second test account).
2. Record: is the label `feedback` applied to the issue after submitting? (Expected by GitHub's
   rules: unknown. GitHub may ignore `labels` for users without triage rights.)

## C. Real URL length that works

1. Write a long text until the link is no longer offered (limit set in the app: 2000
   characters; the form then says so and offers the file).
2. To test beyond 2000 characters, edit a copy of the link by hand (longer `body=`), open it on
   each phone, and in the messenger or browser you use. Record the longest new-issue URL that
   still opens with the full body on Android Chrome and iPhone Safari, and where it breaks.
3. Result decides the final `MAX_FEEDBACK_LINK_LENGTH` (with L19, #59). Unknown until measured.

## D. Feedback file

1. Pick a screenshot with **Choose File**. A thumbnail shows; the GitHub button is disabled with
   an explanation (a screenshot goes only into the file).
2. Tap **Download a feedback file**. Record: where the file lands on each phone, and its name
   (`mustrain-feedback-YYYY-MM-DD.mustrain-feedback.json`).
3. Attach the file to an issue comment on GitHub. Record: which file extensions GitHub accepts
   there (`.json`? `.txt`? only after renaming?), and which extension T30 should use. Unknown
   until tested.
4. Turn on airplane mode and download the file again: it still works.

## E. Look and feel

1. Form usable at phone width in portrait and landscape; keyboard does not hide the Send
   buttons permanently (scroll works).
2. Switch the language (top bar) and reopen the form: texts in ES and FR read correctly.
