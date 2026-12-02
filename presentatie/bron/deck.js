// Builds the UCSIA workshop deck: coloured pages and handwritten titles, after Giorgia Lupi's talks.
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.SKILL + "/scripts/apply_theme.js");
const dims = require("./dims.json");
const IMG = __dirname + "/img/";

const THEME = {
  name: "Hosting Data Portraits",
  headFontFace: "Patrick Hand",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "2A2825", lt1: "FFFFFF", dk2: "2D5D8C", lt2: "FBF8F2",
    accent1: "F29D79", accent2: "1785A1", accent3: "7F5FA5", accent4: "FED408", accent5: "3E7B4F", accent6: "F08080",
    hlink: "2D5D8C", folHlink: "7F5FA5",
  },
};
// page colours, taken from the portraits' own palette
const PAGE = { peach: "F29D79", teal: "1785A1", lilac: "7F5FA5", yellow: "FED408", green: "3E7B4F", blue: "2D5D8C", pink: "F08080", paper: "FBF8F2", ink: "2A2825", grey: "8A867F" };
const HAND = "Patrick Hand";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.title = "Hosting Data Portraits";
pres.author = "Lies Appels";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const W = 13.333, H = 7.5;

// two frames: a coloured statement page, and a paper page with a handwritten title at the top left
// statement pages: ink on light colours, white on deep colours
for (const [title, color] of [["Statement", PAGE.ink], ["Statement white", "FFFFFF"]])
  pres.defineSlideMaster({
    title,
    background: { color: PAGE.peach },
    objects: [{ placeholder: { options: { name: "title", type: "title", x: 0.8, y: 1.3, w: W - 1.6, h: 3.6, fontFace: HAND, fontSize: 88, color, align: "center", valign: "middle" }, text: "" } }],
  });
pres.defineSlideMaster({
  title: "Paper",
  background: { color: PAGE.paper },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: 0.7, y: 0.45, w: W - 1.4, h: 1.1, fontFace: HAND, fontSize: 44, color: PAGE.ink, align: "left", valign: "top" }, text: "" } }],
  slideNumber: { x: W - 1.0, y: H - 0.55, w: 0.5, h: 0.3, fontFace: "Calibri", fontSize: 10, color: PAGE.grey, align: "right" },
});

// place an image inside a box, keeping its proportions
function img(slide, file, box, extra = {}) {
  const [iw, ih] = dims[file];
  const s = Math.min(box.w / iw, box.h / ih), w = iw * s, h = ih * s;
  const x = box.x + (box.align === "left" ? 0 : box.align === "right" ? box.w - w : (box.w - w) / 2);
  const y = box.y + (box.valign === "top" ? 0 : (box.h - h) / 2);
  slide.addImage({ path: IMG + file, x, y, w, h, objectName: file.replace(".png", ""), ...extra });
}
// a phone screenshot in a soft rounded frame
function phone(slide, file, x, y, h) {
  const w = h * 1170 / 2532;
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - 0.08, y: y - 0.08, w: w + 0.16, h: h + 0.16, rectRadius: 0.22, fill: { color: PAGE.ink }, line: { color: PAGE.ink, width: 0 }, objectName: "phone frame" });
  slide.addImage({ path: IMG + file, x, y, w, h, rounding: false, objectName: file.replace(".png", "") });
  return w;
}
function hand(slide, text, opt) { slide.addText(text, { fontFace: HAND, color: PAGE.ink, isTextBox: true, margin: 0, ...opt }); }
function body(slide, text, opt) { slide.addText(text, { fontFace: "Calibri", color: PAGE.ink, fontSize: 16, isTextBox: true, margin: 0, ...opt }); }
function statement(section, title, color, notes, extra) {
  const s = pres.addSlide({ masterName: extra && extra.light ? "Statement white" : "Statement", sectionTitle: section });
  s.background = { color };
  s.addText(title, { placeholder: "title" });
  s.addNotes(notes);
  return s;
}
function paper(section, title, notes) {
  const s = pres.addSlide({ masterName: "Paper", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  s.addNotes(notes);
  return s;
}

/* ---------------- opening ---------------- */
pres.addSection({ title: "Opening" });
let s = statement("Opening", "good morning", PAGE.peach,
`Good morning. It is an honour to open this last day with you.
I would like to begin with one small word.`);
img(s, "portrait-a.png", { x: 0.6, y: 0.4, w: 2.0, h: 2.0 });
img(s, "portrait-c.png", { x: W - 2.7, y: 4.9, w: 2.1, h: 2.1 });
img(s, "portrait-d.png", { x: W - 2.3, y: 0.5, w: 1.6, h: 1.6 });

s = statement("Opening", "data", PAGE.teal,
`Data.
Yes: good morning, and data. That is where this story begins.`, { light: true, size: 160 });

s = paper("Opening", "this is me",
`This is a data portrait. It says something about me: when I get my best ideas, how I define home, what I like to read, how I see the future.
Is there much more to say about me than what you see here? Of course.
But it is a start, and a very personal one. Keep this little face in mind: you will make one yourself later today.`);
img(s, "portrait-lies.png", { x: 0.8, y: 1.6, w: 5.6, h: 5.4 });
const notesMe = [["when I get my best ideas", 2.0], ["how I define home", 2.9], ["what I like to read", 3.8], ["how many languages run through my head", 4.7], ["how I see the future", 5.6]];
for (const [t, y] of notesMe) {
  s.addShape(pres.shapes.OVAL, { x: 7.1, y: y + 0.12, w: 0.22, h: 0.22, fill: { color: PAGE.peach }, line: { color: PAGE.peach, width: 0 }, objectName: "dot" });
  hand(s, t, { x: 7.55, y, w: 5.2, h: 0.5, fontSize: 26 });
}

s = paper("Opening", "and this is me, too",
`Now compare it with images you probably know much better: the bar chart of the steps you walked, the circle of last night's sleep, the curve of your morning run.
They are precise. And yet they tell you surprisingly little about who I am.`);
const chartFrame = { catAxisLabelColor: PAGE.grey, valAxisLabelColor: PAGE.grey, catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 11, valAxisLabelFontSize: 10, titleFontFace: "+mj-lt", titleColor: PAGE.ink, titleFontSize: 20, showTitle: true };
s.addChart(pres.charts.BAR, [{ name: "steps", labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], values: [6200, 8400, 5100, 9800, 7300, 12100, 4300] }],
  { x: 0.6, y: 1.8, w: 4.2, h: 4.4, barDir: "col", chartColors: [PAGE.teal], title: "steps this week", valGridLine: { color: "E3DED5", size: 0.5 }, catGridLine: { style: "none" }, showLegend: false, dataLabelFontSize: 9, ...chartFrame, objectName: "steps chart" });
s.addChart(pres.charts.DOUGHNUT, [{ name: "sleep", labels: ["deep", "light", "REM", "awake"], values: [1.6, 3.4, 1.7, 0.5] }],
  { x: 4.9, y: 1.8, w: 3.8, h: 4.4, chartColors: [PAGE.blue, "8FB2D4", PAGE.lilac, PAGE.peach], title: "last night's sleep (hours)", showLegend: true, legendPos: "b", legendFontFace: "+mn-lt", legendFontSize: 11, legendColor: PAGE.grey, showValue: false, holeSize: 55, ...chartFrame, objectName: "sleep chart" });
s.addChart(pres.charts.LINE, [{ name: "pace", labels: ["1", "2", "3", "4", "5", "6", "7", "8"], values: [6.1, 5.8, 5.9, 5.6, 5.7, 5.4, 5.5, 5.3] }],
  { x: 8.8, y: 1.8, w: 4.0, h: 4.4, chartColors: [PAGE.green], title: "morning run, minutes per km", lineSize: 2, lineDataSymbol: "circle", lineDataSymbolSize: 6, valGridLine: { color: "E3DED5", size: 0.5 }, catGridLine: { style: "none" }, showLegend: false, valAxisMinVal: 5, valAxisMaxVal: 6.5, ...chartFrame, objectName: "run chart" });
body(s, "Example figures", { x: 0.6, y: 6.55, w: 4, h: 0.3, fontSize: 10, color: PAGE.grey });

/* ---------------- data humanism ---------------- */
pres.addSection({ title: "Data humanism" });
s = statement("Data humanism", "data to connect", PAGE.yellow,
`Today I would like to tell you about a research project we are working on.
It starts from a simple idea: to bring data to its full potential, we sometimes have to look through the numbers.
Data is always a way of looking at reality. It is a placeholder for something else, never the real thing. Behind every number there are people and their stories.
So this is not about the numbers. It is about our human nature, and our curiosity.`);

s = statement("Data humanism", "data humanism", PAGE.lilac,
`Giorgia Lupi calls this data humanism.
Working with data then means designing ways to turn the abstract and the uncountable into something we can see and feel, and connect back to our own lives and behaviour.
We connect through data by putting ourselves into the numbers, adding the context of our personal stories. That makes data meaningful, recognisable, and so: connectable.
Data becomes the beginning of the conversation, not the end.`, { light: true, size: 88 });
body(s, "Data becomes the beginning of the conversation, not the end.  — after Giorgia Lupi", { x: 0.8, y: 5.6, w: W - 1.6, h: 0.5, fontSize: 18, color: "FFFFFF", align: "center", italic: true });

s = paper("Data humanism", "numbers without stories",
`This is how others in society often reach us: a newspaper article, a few numbers, no context.
But our world cannot be reduced to a couple of digits and stereotypes. The stories that truly matter are somewhere else.
What is missing here is data humanism. In the Renaissance, humanism put human nature, instead of God, at the centre of how people saw the world. Something similar needs to happen with data. Today data is treated as a keeper of infallible truth about our present and future.
To make data represent us faithfully, and to make it less likely to mislead us, we need ways to include empathy, imperfection and human qualities in how we collect, analyse and show it.
So instead of using data to become more efficient, this project uses data to become more humane.`);
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.8, y: 1.8, w: 6.2, h: 4.8, rectRadius: 0.15, fill: { color: "FFFFFF" }, line: { color: PAGE.grey, width: 1.25, dashType: "dash" }, objectName: "clipping placeholder" });
body(s, "Place a newspaper clipping here", { x: 0.8, y: 3.9, w: 6.2, h: 0.5, fontSize: 14, color: PAGE.grey, align: "center" });
hand(s, "Our world cannot be reduced to a couple of digits and stereotypes.", { x: 7.6, y: 2.2, w: 5.0, h: 2.2, fontSize: 36, valign: "top" });
body(s, "The stories that truly matter are somewhere else.", { x: 7.6, y: 4.6, w: 5.0, h: 0.8, fontSize: 18, color: PAGE.grey });

/* ---------------- what the data needs ---------------- */
pres.addSection({ title: "Connecting across difference" });
s = paper("Connecting across difference", "many layers, many belongings",
`So how do we connect more empathically with another person, and what should the data hold?
Social identity theory and self-categorisation theory point to overlapping memberships: we belong to many groups at once. We can connect in one dimension and differ in another.
Seeing that overlap weakens the binary "we versus them". And seeing yourself as part of several groups protects against identity threat.
So the intervention should not look for harmony in one shared identity. It should recognise differences between groups, and the layered nature of every identity.
Giorgia Lupi's data portraits show how that can look.`);
img(s, "portrait-b.png", { x: 0.9, y: 1.9, w: 3.4, h: 3.4 });
img(s, "portrait-e.png", { x: 4.4, y: 1.9, w: 3.4, h: 3.4 });
hand(s, "we can connect in one layer, and differ in another", { x: 8.3, y: 2.3, w: 4.4, h: 2.0, fontSize: 32, valign: "top" });
body(s, "Social identity theory · Self-categorisation theory", { x: 8.3, y: 4.5, w: 4.4, h: 0.4, fontSize: 13, color: PAGE.grey });

s = statement("Connecting across difference", "from we and they\nto you and me", PAGE.green,
`Intergroup contact theory adds that the intervention has to make people actually meet. Again: data is the beginning of a conversation, certainly not the end.
To reduce prejudice, that conversation has to work on feelings, not only on knowledge, and it has to happen between "you and me" rather than between groups.
So the questions stay personal: your own data, never a choice between two boxes.`, { light: true, size: 80 });
body(s, "Intergroup contact theory", { x: 0.8, y: 6.4, w: W - 1.6, h: 0.4, fontSize: 14, color: "FFFFFF", align: "center" });

s = paper("Connecting across difference", "from noticing difference to asking about it",
`Intergroup dialogue, as a pedagogy, encourages four ways of communicating: engaging yourself, appreciating difference, reflecting critically, and building alliances.
The intervention should help people move from observing differences to asking questions about them.`);
const four = [["engaging self", PAGE.peach], ["appreciating difference", PAGE.teal], ["critical reflection", PAGE.lilac], ["alliance building", PAGE.green]];
four.forEach(([t, c], i) => {
  const x = 0.8 + i * 3.05;
  s.addShape(pres.shapes.OVAL, { x: x + 0.55, y: 2.1, w: 1.7, h: 1.7, fill: { color: c }, line: { color: c, width: 0 }, objectName: "circle " + t });
  hand(s, String(i + 1), { x: x + 0.55, y: 2.1, w: 1.7, h: 1.7, fontSize: 54, color: "FFFFFF", align: "center", valign: "middle" });
  hand(s, t, { x, y: 4.1, w: 2.8, h: 1.0, fontSize: 28, align: "center", valign: "top" });
});
body(s, "Intergroup dialogue", { x: 0.8, y: 6.4, w: 5, h: 0.4, fontSize: 13, color: PAGE.grey });

s = statement("Connecting across difference", "making meaning together", PAGE.blue,
`Roos Van Gasse's work on collective sensemaking adds another layer. Meaning is made together, and that asks for shared goals and for doing things together.
She speaks of connecting through our differences, not in spite of them: diversity is important for thinking and for learning.
In the end this is about becoming aware of the bias we carry when we look at other people, and re-evaluating it. About making sense of our differences together, without having to become more alike, and building a new understanding of you and me, empathically.`, { light: true, size: 80 });
const vg = ["shared goals", "shared doing", "connecting through differences"];
vg.forEach((t, i) => hand(s, t, { x: 0.8 + i * 4.0, y: 5.5, w: 3.8, h: 0.7, fontSize: 30, color: "FFFFFF", align: "center" }));
body(s, "after Roos Van Gasse", { x: 0.8, y: 6.5, w: W - 1.6, h: 0.4, fontSize: 14, color: "FFFFFF", align: "center", italic: true });

s = paper("Connecting across difference", "imagining again",
`Finally, cultural literacy: a dynamic, dialogical practice of making meaning together, negotiating identity, and learning to communicate constructively across difference.
One of its principles is imaginative action: we connect with the lives of others by imagining, and re-imagining, them.
That is why, at some point today, we will lift the code of your portraits and hand out new signs at random. You will have to re-imagine: why do you connect in some layers and differ in others, and what could these new signs mean?`);
img(s, "portrait-lies.png", { x: 0.9, y: 1.9, w: 3.8, h: 3.8 });
hand(s, "→", { x: 4.9, y: 3.2, w: 1.0, h: 1.0, fontSize: 72, align: "center", valign: "middle", color: PAGE.peach });
img(s, "portrait-blank.png", { x: 6.1, y: 1.9, w: 3.4, h: 3.8 });
hand(s, "?", { x: 6.1, y: 2.0, w: 3.4, h: 3.6, fontSize: 120, align: "center", valign: "middle", color: PAGE.lilac });
hand(s, "what could it mean?", { x: 9.8, y: 3.0, w: 3.0, h: 1.2, fontSize: 30, valign: "top" });
body(s, "Cultural literacy · imaginative action", { x: 0.8, y: 6.4, w: 6, h: 0.4, fontSize: 13, color: PAGE.grey });

s = statement("Connecting across difference", "not about becoming alike", PAGE.pink,
`So this project is not about reducing differences, reaching consensus, or building one shared identity.
It is about creating the conditions in which people can recognise one another differently, discover unexpected connections, and develop empathy across difference.`, { size: 84 });
body(s, "It is about recognising one another differently, discovering unexpected connections, and developing empathy across difference.", { x: 1.5, y: 5.3, w: W - 3.0, h: 0.9, fontSize: 20, align: "center" });

/* ---------------- the workshop ---------------- */
pres.addSection({ title: "Workshop" });
s = paper("Workshop", "eight questions",
`For this workshop we chose eight questions. They are light and personal, with enough depth for a real conversation.
They are about people, not about boxes: about how someone lives and thinks. That is the "you and me" level.
Every answer adds one hand-drawn sign to a small grey face.
The questions are adapted from Giorgia Lupi's Data Portraits at TED2017.`);
img(s, "legend-1.png", { x: 0.7, y: 1.55, w: 5.9, h: 5.3, valign: "top", align: "left" });
img(s, "legend-2.png", { x: 6.9, y: 1.55, w: 5.9, h: 5.3, valign: "top", align: "left" });
body(s, "Questions adapted from Giorgia Lupi's Data Portraits (TED2017). Faces after Nicky Case, The Wisdom and/or Madness of Crowds (public domain).", { x: 0.7, y: 6.95, w: W - 2.2, h: 0.3, fontSize: 10, color: PAGE.grey });

s = paper("Workshop", "let's play",
`Here is what we will do together.
One: scan the code on the screen and answer the eight questions. Your portrait appears on the shared screen, next to everyone else's.
Two: somewhere in this room, portrait-relatives are to be found. Your phone sends a tone too high to hear and listens for your group; the bubble grows warmer as you come closer. Once you have found each other, you choose a name together.
Three: then we lift the code. Your name stays, but your signs are shuffled, and together you give them new meaning.`);
const steps = [["phone-question.png", "1  make your portrait"], ["phone-search.png", "2  find each other"], ["phone-lifted.png", "3  lift the code"]];
steps.forEach(([f, t], i) => {
  const x = 1.0 + i * 4.1, w = phone(s, f, x + 0.9, 1.65, 4.3);
  hand(s, t, { x, y: 6.2, w: 3.9, h: 0.6, fontSize: 28, align: "center" });
});

s = paper("Workshop", "together, on one screen",
`Everything comes together on this screen. When two people find each other, a line appears between their portraits and they slide towards each other.
Groups appear one by one, and their names follow.`);
img(s, "screen-search.png", { x: 0.7, y: 1.55, w: W - 1.4, h: 5.5 });

/* ---------------- closing ---------------- */
pres.addSection({ title: "Closing" });
s = statement("Closing", "thank you", PAGE.teal,
`Derrida wrote about hospitality: we can never fully do justice to the other person. We are not them, and we cannot fully grasp their otherness.
But we can make the effort: stay open, and give shape to that otherness with empathy.
We believe that data, in its human form, can help us do just that.
Thank you.`, { light: true, size: 120 });
body(s, "We can never fully do justice to the other. But we can make the effort, and imagine them with care.", { x: 1.5, y: 5.4, w: W - 3.0, h: 0.9, fontSize: 20, color: "FFFFFF", align: "center", italic: true });
img(s, "portrait-lies.png", { x: 0.6, y: 0.5, w: 1.8, h: 1.8 });

(async () => {
  await pres.writeFile({ fileName: __dirname + "/Hosting-Data-Portraits-UCSIA.pptx" });
  await applyTheme(__dirname + "/Hosting-Data-Portraits-UCSIA.pptx", THEME);
  console.log("written");
})();
