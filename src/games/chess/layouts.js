// The four layouts to try on a phone (address ?chess-preview). Stage 2 only.
//   side    width of the eight squares (metres on the table)
//   pitch   how steeply the camera looks down (degrees)
//   keep    how much of the Brain must stay in the picture
//   panel   width of each side column (CSS px, for a screen `w` px wide)
const column = (share, min, max) => (w) => Math.round(Math.min(max, Math.max(min, w * share)));

export const LAYOUTS = {
  //   shrink  how much smaller the Brain is drawn     sink  how far he sits down into the table
  A: { name: 'العقل كامل', side: 0.8, pitch: 50, shrink: 0.1, sink: 0, keep: 'whole', panel: column(0.19, 124, 180), hidden: false },
  B: { name: 'لوح أكبر', side: 0.92, pitch: 58, shrink: 0.14, sink: 0.17, keep: 'head', panel: column(0.17, 116, 160), hidden: false },
  C: { name: 'أقصى لوح', side: 0.98, pitch: 66, shrink: 0.3, sink: 0.16, keep: 'face', panel: column(0.17, 116, 160), hidden: true },
  // D, from the owner's sketch: almost from above; the small Brain stands on the table
  // beside the far right corner of the board.
  D: { name: 'من الأعلى', side: 0.6, pitch: 72, shrink: 0.7, sink: 0, keep: 'beside', set: 'clear', panel: column(0.17, 116, 160), hidden: true },
};
