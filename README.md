**English** | [한국어](README.ko.md)

# KBO Postseason Simulator (가을야구연구소)

A web app for working out the KBO (Korean professional baseball) postseason race yourself: which results each club still needs to make the top five, which "what if" combinations of the remaining games get a club into a given place, and what the final table is likely to look like based on win percentage and Pythagorean win expectation.

Live site: https://fallball-lab.pages.dev/ (the app's interface is in Korean). It is an unofficial fan project, not affiliated with the KBO or any club.

## What it does

- **Pick the remaining games.** Every remaining fixture of the regular season is laid out on a calendar. Tap the winner (or the middle button for a draw) and the standings update instantly. Fixtures that are not yet scheduled are listed separately as the leftover head-to-head games between each pair of clubs.
- **Qualification scenarios ("what if").** Choose a club and a place, and the app shows whether that place is still reachable and fills the calendar with one *realistic* sequence of results that gets there, rather than a script in which the club simply wins every game. Places that can no longer be reached are worked out arithmetically, not by sampling.
- **Elimination check.** A club is marked as out when, even if it wins every remaining game, five rivals would still finish above it. The check is deliberately conservative and ignores tiebreak rules, so it never marks a club out too early.
- **Predict the rest of the season.** Four auto-fill methods, all based on the snapshot's real records:
  - *Head-to-head (fixed):* the club with more wins in the season series wins; then run differential, then current rank.
  - *Pythagorean (fixed):* each club's expected win percentage from runs scored and allowed (exponent 1.83), turned into a matchup probability with the Log5 method; the favourite always wins.
  - *Pythagorean (random draw):* the same probabilities, but each game is drawn at random.
  - *Random:* every game 50:50, as a baseline to compare the others against.
- **KBO rules.** Win percentage is W / (W + L) with draws excluded. Clubs level on win percentage share a place until the season is complete; then the KBO tiebreak rules apply (a one-game tiebreaker for 1st or 5th place between two clubs, head-to-head record otherwise). The postseason bracket is shown as a mountain graphic: 1st goes straight to the Korean Series, 4th and 5th meet in the wild-card round where 4th starts with a one-win advantage.
- **Save, share and score.** Picks are saved in the browser (no account, no server). A scenario can be shared as a link, and saved predictions are scored automatically against the real results once the data is refreshed.

## Asian Games qualification scenarios

The app also served the baseball Super Round of the 2026 Asian Games (Aichi-Nagoya) as a separate view (`src/postseason/AsianGames.jsx`, `src/postseason/agdata.js`). The four-team round robin carried over results from the preliminary groups, and ties were broken by the WBSC rules: the head-to-head record between the tied teams first, then TQB (runs scored per inning batted minus runs allowed per inning fielded, counting only the games between those teams). The data module models the innings each side actually batted, so a home team that did not bat in the ninth is counted correctly. The view now shows the final Super Round table, all its games, and the gold and bronze medal match-ups.

## Data

`src/postseason/snapshot.json` is a static snapshot of the official KBO standings, head-to-head records, completed results and remaining schedule. Runs scored and allowed are totals from completed games. `scripts/collect-postseason.mjs` collects a new snapshot from the official KBO site using a local Chrome browser and only replaces the file when the collected data passes its checks:

```sh
node scripts/collect-postseason.mjs --write
```

The site is not a live service: it shows the data as of the last refresh and redeploy. Results are probability-based scenarios, not guarantees of the actual outcome or of qualification.

## Run and test

Requires Node.js. The tests use Playwright with a local Chrome.

```sh
npm ci
npm run dev        # development server
npm run build      # static build in dist/
npx playwright test tests/postseason.spec.js
```

The build is a static site with no backend; it can be hosted on any static host (it is currently on Cloudflare Pages).

Optional build-time settings (see `.env.example`; these are public values, not secrets): `VITE_SPONSOR_NAME` and `VITE_SPONSOR_URL` for a direct sponsor link, and `VITE_KAKAO_JAVASCRIPT_KEY` for sharing to KakaoTalk.

## Project layout

```
index.html                   entry page
src/postseason/App.jsx       the simulator UI
src/postseason/engine.js     standings, tiebreaks, win probabilities, scenarios, share codes
src/postseason/snapshot.json KBO data snapshot
src/postseason/agdata.js     Asian Games Super Round data and tiebreak logic
scripts/                     data collector and asset generators
tests/postseason.spec.js     Playwright tests
```

The club characters are original team-coloured drawings, not official mascots. No club logos are included.
