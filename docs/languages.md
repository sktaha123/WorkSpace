# Languages

People who only do the work can use their screens in Hindi. The choice belongs to the phone, not to the account.

- **Offered once** on Home on a phone ("हिन्दी में देखें") until someone taps it or closes it. After that it is in Menu > Language, where everyone
  has it, so that an owner can see what their workers see.
- **Translated**: Home on a phone, My work and the task panel, steps, "I'm stuck", photos and the camera, suggesting a
  task, the menu and tabs, and what the server answers on those screens.
- **Still English**: Chat, Leave, Attendance, Calendar, alerts and notifications, sign-in, and everything for managers.
  The menu says so.
- What people write themselves (task titles, steps, names) is never translated.

How: `tr('English text')` from `client/src/utils/language.js`. The English text is the key, `client/src/utils/hi.js`
holds the Hindi, and a text without a translation stays English. Values go in as `{n}`. Changing the language loads the
app again, so texts may be read once when a file loads. `trServer` puts answers of the server into Hindi in
`services/api.js`: a changed server message needs its line in `hi.js` changed too.

Writing Hindi: the words people use at work (मैनेजर, फ़ोटो, प्रोजेक्ट), and no forms that say whether someone is a man or
a woman: "काम रुक गया है", not "मैं अटक गया हूँ". `server/test/hindi.test.js` checks that no placeholder is lost.
