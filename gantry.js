// =====================================================================
//  GANTRY MAINTENANCE CHECKLIST
//  One line per Pass / Fail row, in the order of the Word template.
//    id    short name; the form saves the answer as "gR<id>" and the remark as "gN<id>"
//    sn    the S/N shown; rows with the same number share one S/N cell
//    text  the test's wording: a key in i18n.js (4 languages)
//    sub   optional smaller lines under the test
//  Used by index.html (the form) and admin.html (the records page).
//  Do not reuse or change an id once reports have been saved with it.
// =====================================================================

window.MQ_GANTRY_ITEMS = [
  { id: "1", sn: "1", text: "gT1" },
  { id: "2", sn: "2", text: "gT2" },
  { id: "3", sn: "3", text: "gT3" },
  { id: "4", sn: "4", text: "gT4" },
  { id: "5", sn: "5", text: "gT5" },
  { id: "6", sn: "6", text: "gT6" },
  { id: "7", sn: "7", text: "gT7" },
  { id: "8a", sn: "8", text: "gT8a" },
  { id: "8b", sn: "8", text: "gT8b" },
  { id: "9a", sn: "9", text: "gT9a", sub: ["gSubOpen1", "gSubHold8", "gSubClose1"] },
  { id: "9b", sn: "9", text: "gT9b", sub: ["gSubOpen1", "gSubHold2", "gSubClose1"] },
  { id: "10", sn: "10", text: "gT10" },
  { id: "11", sn: "11", text: "gT11" },
  { id: "12", sn: "12", text: "gT12" },
  { id: "13", sn: "13", text: "gT13" },
  { id: "14", sn: "14", text: "gT14" },
  { id: "15", sn: "15", text: "gT15" },
  { id: "16", sn: "16", text: "gT16" },
];
