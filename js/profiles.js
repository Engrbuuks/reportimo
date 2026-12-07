/*
  IMO PROJECT: APPS AND CANDIDATES

  IMO_APPS lists the 8 calling apps. Each app has the LGAs it calls and, for
  every candidate it calls for, the LGAs where that candidate is asked about.
  A senator's app also asks about the House of Reps candidate in that LGA, so
  one call can carry an answer for two candidates.

  PROFILES lists the 12 candidates. Each candidate gets their own client
  report, internal audit and sentiment report, built only from the calls that
  asked about them.

  To change a photo, replace assets/profiles/<id>/portrait.jpg and face.jpg
  (square photos work best). To change colours, edit the candidate's theme.
*/

/* One colour per LGA, used in every chart across the project. */
window.IMO_LGA = {
  'Aboh Mbaise': { color: '#1F6FB2' },
  'Ngor Okpala': { color: '#C2410C', alias: ['Ngor-Okpala', 'Ngor'] },
  'Ikeduru': { color: '#15803D' },
  'Mbaitoli': { color: '#7C3AED' },
  'Owerri Municipal': { color: '#B45309', alias: ['Owerri Municipal Council', 'Owerri Muni', 'Municipal'] },
  'Owerri North': { color: '#0E7490' },
  'Owerri West': { color: '#BE185D' },
  'Ahiazu Mbaise': { color: '#4D7C0F', alias: ['Ahiazu'] },
  'Ezinihitte Mbaise': { color: '#9F1239', alias: ['Ezinihitte'] },
  'Ehime Mbano': { color: '#1D4ED8', alias: ['Ehime'] },
  'Ihitte/Uboma': { color: '#C2410C', alias: ['Ihitte Uboma', 'Ihitte-Uboma', 'Uboma'] },
  'Obowo': { color: '#15803D' },
  'Isiala Mbano': { color: '#7C3AED', alias: ['Isiala'] },
  'Okigwe': { color: '#B45309' },
  'Onuimo': { color: '#0E7490', alias: ['Unuimo'] },
  'Ideato North': { color: '#BE185D' },
  'Ideato South': { color: '#1F6FB2' },
  'Oguta': { color: '#15803D' },
  'Ohaji/Egbema': { color: '#C2410C', alias: ['Ohaji Egbema', 'Ohaji-Egbema', 'Ohaji'] },
  'Oru West': { color: '#7C3AED' },
  'Oru East': { color: '#B45309' },
  'Orsu': { color: '#0E7490' },
  'Orlu': { color: '#9F1239' },
  'Isu': { color: '#1D4ED8' },
  'Njaba': { color: '#C2410C' },
  'Nkwerre': { color: '#15803D' },
  'Nwangele': { color: '#7C3AED' }
};

/* The 8 apps. `match` words help recognise each app's CSV from its file name.
   In `candidates`, lgas: 'all' means every LGA the app calls. The candidate
   listed first on an app is asked about first. */
window.IMO_APPS = [
  {
    id: 'mbata', label: 'Prince Alex Mbata (Imo East)', match: ['mbata', 'pam', 'imo east', 'owerri zone'],
    lgas: ['Aboh Mbaise', 'Ngor Okpala', 'Ikeduru', 'Mbaitoli', 'Owerri Municipal', 'Owerri North', 'Owerri West', 'Ahiazu Mbaise', 'Ezinihitte Mbaise'],
    candidates: [
      { id: 'mbata', lgas: 'all' },
      { id: 'amadi', lgas: ['Ikeduru', 'Mbaitoli'] },
      { id: 'okere', lgas: ['Owerri Municipal', 'Owerri North', 'Owerri West'] }
    ]
  },
  {
    id: 'ndubueze', label: 'Sen. Patrick Ndubueze (Imo North)', match: ['ndubueze', 'imo north', 'okigwe zone', 'chiwuba'],
    lgas: ['Ehime Mbano', 'Ihitte/Uboma', 'Obowo', 'Isiala Mbano', 'Okigwe', 'Onuimo'],
    candidates: [
      { id: 'ndubueze', lgas: 'all' },
      { id: 'okeke', lgas: ['Ehime Mbano', 'Ihitte/Uboma', 'Obowo'] },
      { id: 'agasu', lgas: ['Isiala Mbano', 'Okigwe', 'Onuimo'] }
    ]
  },
  { id: 'nwogu', label: 'Hon. Mathew Nwogu', match: ['nwogu', 'mathew', 'matthew'], lgas: ['Aboh Mbaise', 'Ngor Okpala'], candidates: [{ id: 'nwogu', lgas: 'all' }] },
  { id: 'doris', label: 'Hon. Doris Anyanwu', match: ['doris', 'anyanwu'], lgas: ['Ahiazu Mbaise'], candidates: [{ id: 'doris', lgas: 'all' }] },
  { id: 'anyama', label: 'Hon. Sandra Anyama', match: ['anyama', 'sandra'], lgas: ['Ideato North', 'Ideato South'], candidates: [{ id: 'anyama', lgas: 'all' }] },
  { id: 'dibiagwu', label: 'Hon. Eugene Dibiagwu', match: ['dibiagwu', 'eugene'], lgas: ['Oguta', 'Ohaji/Egbema', 'Oru West'], candidates: [{ id: 'dibiagwu', lgas: 'all' }] },
  { id: 'nwachukwu', label: 'Hon. Canice Moore Nwachukwu', match: ['nwachukwu', 'canice', 'cmn'], lgas: ['Oru East', 'Orsu', 'Orlu'], candidates: [{ id: 'nwachukwu', lgas: 'all' }] },
  { id: 'ozurigbo', label: 'Hon. Ugonna Ozurigbo (OZB)', match: ['ozurigbo', 'ozb', 'ugonna'], lgas: ['Isu', 'Njaba', 'Nkwerre', 'Nwangele'], candidates: [{ id: 'ozurigbo', lgas: 'all' }] }
];

(function () {
  const THEMES = {
    mbata: { headerFrom: '#2A1A14', headerMid: '#4A2E22', headerTo: '#8A5A3C', brand: '#9A5B33', brandStrong: '#3A2418', brandSoft: '#F7EEE6', rule: '#D9AE85', badge: '#3A2418', highlight: '#F2C9A0', volunteer: '#3A2418' },
    ndubueze: { headerFrom: '#0A1430', headerMid: '#12224A', headerTo: '#1C3470', brand: '#1C3470', brandStrong: '#0A1430', brandSoft: '#EAEEF8', rule: '#E0182A', badge: '#E0182A', highlight: '#F3C243', volunteer: '#E0182A' },
    nwogu: { headerFrom: '#4A0614', headerMid: '#7A0C24', headerTo: '#A81434', brand: '#A01030', brandStrong: '#5A0818', brandSoft: '#FBE7EB', rule: '#1F2A44', badge: '#A01030', highlight: '#FF9FB2', volunteer: '#1F2A44' },
    doris: { headerFrom: '#0B3B4A', headerMid: '#0F5A6E', headerTo: '#178A9E', brand: '#0F6E85', brandStrong: '#0B3B4A', brandSoft: '#E4F3F6', rule: '#E0A02A', badge: '#0B3B4A', highlight: '#7FE0F0', volunteer: '#E0A02A' },
    anyama: { headerFrom: '#5A3318', headerMid: '#8E5428', headerTo: '#C98345', brand: '#B06A32', brandStrong: '#6B3E1E', brandSoft: '#FBF0E5', rule: '#DCA06A', badge: '#B5652C', highlight: '#FFD6A8', volunteer: '#6B3E1E' },
    dibiagwu: { headerFrom: '#141414', headerMid: '#3A1E10', headerTo: '#D9500A', brand: '#E2560C', brandStrong: '#1E1E1E', brandSoft: '#FDEDE3', rule: '#F05A0A', badge: '#F05A0A', highlight: '#FFB27A', volunteer: '#1E1E1E' },
    nwachukwu: { headerFrom: '#1F2236', headerMid: '#2E3250', headerTo: '#14A06F', brand: '#12936A', brandStrong: '#23263C', brandSoft: '#E3F5EE', rule: '#14A06F', badge: '#23263C', highlight: '#F2B58F', volunteer: '#23263C' },
    ozurigbo: { headerFrom: '#4E0E20', headerMid: '#7C1832', headerTo: '#A02040', brand: '#A02040', brandStrong: '#5C1226', brandSoft: '#FAE8EC', rule: '#D02030', badge: '#5C1226', highlight: '#FFB0C0', volunteer: '#2B2B2B' }
  };
  const APC = 'assets/common/apc.png', BRAVO = 'assets/common/bravo.png';
  const lgaList = names => names.map(n => ({ name: n, color: window.IMO_LGA[n].color, alias: window.IMO_LGA[n].alias || [] }));
  const appOf = id => window.IMO_APPS.find(a => a.candidates.some(c => c.id === id));
  const lgasOf = id => { const a = appOf(id), c = a.candidates.find(x => x.id === id); return c.lgas === 'all' ? a.lgas : c.lgas; };

  /* role: senate, rep or assembly. aliases: words agents may use for this
     candidate in the feedback (surname, first names, nicknames). Role words
     such as "senator" and "rep" are added automatically on shared apps. */
  const C = [
    { id: 'mbata', role: 'senate', candidateTitle: 'Senatorial Candidate', candidateName: 'Prince Alex Mbata', shortName: 'Prince Mbata', constituency: 'Imo East (Owerri Zone) Senatorial District', theme: 'mbata', aliases: ['mbata', 'pam', 'alex mbata', 'prince alex'] },
    { id: 'amadi', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Akarachi Amadi', shortName: 'Hon. Amadi', constituency: 'Ikeduru / Mbaitoli Federal Constituency', theme: 'mbata', aliases: ['amadi', 'akarachi'] },
    { id: 'okere', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Tochukwu Chinedu Okere', shortName: 'Hon. Okere', constituency: 'Owerri Municipal / Owerri North / Owerri West Federal Constituency', theme: 'mbata', aliases: ['okere', 'tochukwu okere', 'chinedu okere'] },
    { id: 'ndubueze', role: 'senate', candidateTitle: 'Distinguished Senator', candidateName: 'Patrick Chiwuba Ndubueze', shortName: 'Sen. Ndubueze', constituency: 'Imo North (Okigwe Zone) Senatorial District', theme: 'ndubueze', aliases: ['ndubueze', 'chiwuba', 'patrick ndubueze'] },
    { id: 'okeke', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Jonas Okeke Onwuegbuchulam', shortName: 'Hon. Onwuegbuchulam', constituency: 'Ehime Mbano / Ihitte-Uboma / Obowo Federal Constituency', theme: 'ndubueze', aliases: ['onwuegbuchulam', 'okeke', 'jonas'] },
    { id: 'agasu', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Emmanuel Agasu', shortName: 'Hon. Agasu', constituency: 'Isiala Mbano / Okigwe / Onuimo Federal Constituency', theme: 'ndubueze', aliases: ['agasu'] },
    { id: 'nwogu', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Mathew Nwogu', shortName: 'Hon. Nwogu', constituency: 'Aboh Mbaise / Ngor Okpala Federal Constituency', theme: 'nwogu', party: BRAVO, aliases: ['nwogu', 'mathew', 'matthew'] },
    { id: 'doris', role: 'assembly', candidateTitle: 'Honorable', candidateName: 'Doris Anyanwu', shortName: 'Hon. Anyanwu', constituency: 'Ahiazu Mbaise State Constituency', theme: 'doris', party: BRAVO, aliases: ['doris', 'anyanwu'] },
    { id: 'anyama', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Sandra Anyama', shortName: 'Hon. Anyama', constituency: 'Ideato North / Ideato South Federal Constituency', theme: 'anyama', aliases: ['anyama', 'sandra'] },
    { id: 'dibiagwu', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Eugene Dibiagwu', shortName: 'Hon. Dibiagwu', constituency: 'Oguta / Ohaji-Egbema / Oru West Federal Constituency', theme: 'dibiagwu', aliases: ['dibiagwu', 'eugene'] },
    { id: 'nwachukwu', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Canice Moore Nwachukwu', shortName: 'Hon. Nwachukwu', constituency: 'Oru East / Orsu / Orlu Federal Constituency', theme: 'nwachukwu', aliases: ['nwachukwu', 'canice', 'moore', 'cmn'] },
    { id: 'ozurigbo', role: 'rep', candidateTitle: 'Honorable', candidateName: 'Ugonna Ozurigbo', shortName: 'Hon. Ozurigbo', constituency: 'Isu / Njaba / Nkwerre / Nwangele Federal Constituency', theme: 'ozurigbo', aliases: ['ozurigbo', 'ozuruigbo', 'ugonna', 'ozb'] }
  ];

  window.PROFILES = C.map(c => {
    const app = appOf(c.id);
    const surname = c.candidateName.split(' ').slice(-1)[0];
    return {
      id: c.id, appId: app.id, role: c.role, aliases: c.aliases,
      label: `${c.shortName} · ${c.constituency.replace(/ (Federal|State) Constituency| Senatorial District/, '')}`,
      candidateTitle: c.candidateTitle, candidateName: c.candidateName, shortName: c.shortName,
      submissionLabel: `${surname}'s Submission`, auditSubmissionLabel: "Bravo's Submission",
      division: 'Voters Engagement Division', constituency: c.constituency,
      partyLogo: c.party || APC,
      candidateImage: `assets/profiles/${c.id}/portrait.jpg`, candidateFace: `assets/profiles/${c.id}/face.jpg`,
      candidateImageStyle: 'framed',
      callStartDate: '', network: 'MTN', airtimeRatePerMinute: 10.17,
      theme: THEMES[c.theme],
      lgas: lgaList(lgasOf(c.id))
    };
  });
})();
