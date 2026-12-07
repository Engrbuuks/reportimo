# Bravo Imo Report Generator

A web page that turns the CallSessions CSV exports from the **8 Imo apps** into daily reports for **12 candidates**. For each candidate it produces:

* **Client report (AVOC)**: 3 pages.
* **Internal audit**: 10 pages, or 11 with a telco match file.
* **Sentiment analysis**: 5 pages plus the feedback register.

It also produces the **Imo overview**: one dashboard of every call from all 8 apps added together. Each call is counted once, as the agent coded it.

There are three report styles:

* **Classic**: landscape.
* **Dashboard**: portrait.
* **Highlights**: portrait magazine pages, styled after an annual report's "Highlights of the year" spread. In this style the client report uses the magazine look, while the internal audit and sentiment report use the Dashboard layout on the same portrait page. The Imo overview always uses the Highlights look.

You can download one candidate at a time, or **all candidates together in one PDF**, with the Imo overview at the front.

Everything runs in the browser. The call files are never uploaded anywhere.

## The 8 apps and who they call for

| App | Calls for | Where |
|---|---|---|
| Prince Alex Mbata (Imo East) | Alex Mbata (Senate), and the House of Reps candidate for the LGA | Mbata in all 9 LGAs; Akarachi Amadi in Ikeduru and Mbaitoli; Tochukwu Chinedu Okere in Owerri Municipal, North and West |
| Sen. Patrick Ndubueze (Imo North) | Patrick Ndubueze (Senate), and the House of Reps candidate for the LGA | Ndubueze in all 6 LGAs; Jonas Okeke Onwuegbuchulam in Ehime Mbano, Ihitte/Uboma and Obowo; Emmanuel Agasu in Isiala Mbano, Okigwe and Onuimo |
| Hon. Mathew Nwogu | Nwogu | Aboh Mbaise, Ngor Okpala |
| Hon. Doris Anyanwu | Doris Anyanwu (state assembly) | Ahiazu Mbaise |
| Hon. Sandra Anyama | Anyama | Ideato North, Ideato South |
| Hon. Eugene Dibiagwu | Dibiagwu | Oguta, Ohaji/Egbema, Oru West |
| Hon. Canice Moore Nwachukwu | Nwachukwu | Oru East, Orsu, Orlu |
| Hon. Ugonna Ozurigbo (OZB) | Ozurigbo | Isu, Njaba, Nkwerre, Nwangele |

This list lives in `js/profiles.js` (`IMO_APPS`). Change it there if the apps or candidates change.

## Using it (team leads)

1. Open the site.
2. Drop the day's CSV from each app onto the upload box. You can drop all 8 at once.
   * Each file is matched to its app by its file name (for example a name containing "mbata" or "ozb"), or by the LGAs it called.
   * If a file lands in the wrong place, use **Choose** or **Replace** next to the right app.
3. Pick a candidate under **Candidate**. The box below it shows how many calls belong to them and how each answer was read.
4. Check the settings: **Calls started on** (used to number the days), airtime rate and report style.
5. If **New statuses found** appears, say what each status means. The generator remembers your choice.
6. Read through the reports. Every narrative box, quote and list can be clicked and edited. Edits are kept per candidate.
7. Download:
   * **This candidate**: the client report, internal audit or sentiment analysis PDF.
   * **Imo overview**: open the **Imo overview** tab, or press **Download Imo overview (PDF)**.
   * **All candidates together**: tick the kinds of report, then press **Download all candidates (one PDF)**. The Imo overview pages always print in portrait, even in the Classic style.

   In the print window:
   * choose **Save as PDF**
   * set layout to **Landscape** (Classic) or **Portrait** (Dashboard)
   * set margins to **None**
   * tick **Background graphics**

   Use Chrome or Edge.

## How shared calls are read

On the Mbata and Ndubueze apps, one call can ask about two candidates. The agent writes the voter's answers in the Feedback column. `js/answers.js` reads each note and gives every candidate on the call their own answer:

| What the agent writes | How it is read |
|---|---|
| `Mbata yes, Okere no` · `will vote for Mbata but not Okere` | By name: each part goes to the candidate it names |
| `senator yes, rep not sure` | By role: senator, senate, distinguished / rep, reps, hon, honourable |
| `yes to both` · `will vote for all of them` | Both candidates get the same answer |
| `Yes, No` · `yes yes` | Answers only, read in the order asked: senator first, then the Rep |
| `will vote` · `the road is bad` | Names nobody, so it applies to every candidate on the call |
| `Mbata yes` (Rep not mentioned) | No answer recorded for the Rep. That call counts as **Follow up** for the Rep, never as support |
| `only Mbata` | Mbata Yes; the other candidate counts as **Undecided** |
| No feedback at all | Every candidate on the call shares the call outcome the agent chose |
| `wrong number`, `not the person`, `language barrier`, `speaks only Hausa` | **Wrong number** for every candidate on the call |
| Not connected, wrong number, call back, network | The same for every candidate on the call |

Each answer becomes Positive (or Volunteer, if the agent chose Volunteer), Negative or Undecided for that candidate. That candidate's reports then use only the part of the note about them.

**Tip for agents:** write one answer per candidate, with their surname. For example: `Mbata yes, Okere no`.

**Checking the reading:** for a candidate on a shared app, **Download answers read from shared calls (CSV)** lists every call with each candidate's answer and how it was read.

## Progress across days

Every time reports are built, the day's totals for every app and every candidate are saved in this browser. Once two or more days are saved:

* each client report gains a **Progress since Day 1** page, in the chosen style, showing:
  * voters reached and supportive voters so far;
  * support today against the day before and Day 1;
  * a support-by-day chart;
  * voters reached each day with a running total;
  * a day-by-day table (Classic and Dashboard styles);
* the **Imo overview** gains the same page for all apps added together.

A day's figures are replaced if you upload that day's files again, app by app, so a late or corrected file simply updates its app. Reports for an earlier day only use the days up to that day.

**Daily history** (step 7 on the left) shows which days are saved:

* **Download history file** saves a copy. Do this regularly.
* **Load history file** adds a saved copy, for example on another computer.
* **Clear history** removes every saved day from this browser.

History lives in the browser where the reports were built. If several people build reports, share the history file, or have one person build them.

## The LGA map

The client report's **Where support is strongest** page shows the candidate's LGAs on a map of Imo, each shaded by its support rate, with neighbouring LGAs shown faintly. In the Classic and Dashboard styles it replaces the ward bubble chart, which stays in the internal audit. The Imo overview shows all 27 LGAs. Boundaries come from geoBoundaries (www.geoboundaries.org), Nigeria ADM2, CC BY 4.0, simplified in `js/imo_map.js`.

## Wrong number

**Wrong number** is a disposition of its own. Someone answered, so it counts as a contact: a wrong number is included in voters reached (impressions), next to Inapplicable. It is never counted as support. A call becomes Wrong number when:

* the status is Wrong number (or Language, Language barrier), or
* the feedback says wrong number, not the person, or a language barrier (for example "does not understand", "speaks only Hausa"), **whatever status the agent chose**.

Inapplicable now covers only voters who can't vote, are not resident or are out of town. The words that trigger Wrong number are in `js/rules.js` under `wrongNumber`. To stop counting Wrong number as reached, move its line from `impressionClasses` to `nonImpressionClasses` in the same file.

## Putting it on GitHub Pages

1. Create a new repository on GitHub, for example `bravoreports-imo`.
2. Upload every file and folder from this package to the root of the repository, keeping the folder structure.
3. Go to **Settings → Pages**. Set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, then press **Save**.
4. After a minute the site is live at `https://<youraccount>.github.io/bravoreports-imo/`.

## Photos, colours and party logos

* **Photos:** each candidate's photos are in `assets/profiles/<id>/`, as `portrait.jpg` and `face.jpg` (square works best).
  * The seven app candidates' photos are cut from their app banners, which are small. Replace them with full-size photos when you have them.
  * Amadi, Okere, Onwuegbuchulam, Agasu and Doris Anyanwu have initials placeholders until real photos are added.
* **Colours:** each candidate's colours come from their banner, and are set in `js/profiles.js` (`THEMES`). The Reps on a senator's app use the senator's colours.
* **Party logos:** the APC logo is used for every candidate except Mathew Nwogu (APP) and Doris Anyanwu, who show the Bravo logo. To use another logo, put it in `assets/common/` and set `party:` for that candidate in `js/profiles.js`.

## Files

```
index.html         control panel and preview
css/imo.css        upload slots and the all-candidates bundle
js/profiles.js     the 8 apps, the 12 candidates, LGA colours
js/answers.js      reads shared calls for each candidate
js/pages_hl.js     Highlights style pages and the Imo overview
js/pages_trend.js  Progress since Day 1 pages and the saved daily totals
js/map.js          LGA map; js/imo_map.js holds the Imo LGA outlines
css/hl.css         Highlights style design
js/app.js          file loading, settings, PDF and CSV downloads
js/rules.js        statuses, keywords, thresholds (unchanged rules, plus UNDECIDED)
js/metrics.js, charts.js, content.js, pages*.js, sentiment.js, fit.js   the report engine, as in BravoReports
samples/           synthetic exports for all 8 apps, for testing only
```

The files in `samples/` are **synthetic**. Delete them before sharing if you prefer.
