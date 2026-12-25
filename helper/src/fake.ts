import { readdirSync, readFileSync } from "node:fs"
import { compileScene } from "./scene.ts"
import { compileExercise } from "./exercise.ts"
import { compileWorked } from "./worked.ts"
import { Phones } from "./phones.ts"
import { apiData } from "./data.ts"
import { boundFrom } from "./mathly.ts"

const out = (msg: object) => process.stdout.write(JSON.stringify(msg) + "\n")
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const running = new Map<string, { stopped: boolean; steers?: { id: string; text: string }[] }>()
const folders = new Map<string, string>()
const opened = new Map<string, { provider: string; session: string }>()
const bound = new Map<string, { title?: string }>()
const phones = new Phones(apiData())
let mathlyIn = process.env.SKYRA_FAKE_MATHLY !== "signed_out"

const english = `Before I show you, make a guess. If a planet sits **twice as far** from the sun as Earth, is its year twice as long, more, or less?

Then check it. Drag the planet outward and watch its year.`

const englishAfter = `The rule behind it is $T^2 = r^3$, so $T = r^{3/2}$. Two things to notice:

- At $r = 2$ the year is $2^{1.5} \\approx 2.83$, more than twice as long.
- The magnetic quantum number $m_\\ell$ runs from $-\\ell$ to $\\ell$, and $\\frac{d}{t}$ sits on the line.`

const arabic = `قبل أن أشرح، خمّن أولاً. إذا كان كوكب أبعد عن الشمس بمرتين من الأرض، فهل تكون سنته أطول بمرتين، أم أكثر، أم أقل؟

حرّك الكوكب إلى الخارج وراقب طول سنته.`

const arabicAfter = `القانون الذي سنصل إليه هو $T^2 = r^3$، ومنه نجد أن $T = 2^{1.5} \\approx 2.83$ سنة.

- السرعة $v = \\frac{d}{t}$ حيث $d$ المسافة و $t$ الزمن.
- عدد الكم المغناطيسي $m_\\ell$ يأخذ القيم من $-\\ell$ إلى $\\ell$.`

const keplerScene = `scene plane {
  x: [0, 4]
  y: [0, 8]
  grid
  param r = 1 { range: [0.3, 4], step: 0.05 }
  curve year = x^1.5 { where: x > 0 }
  point planet = (r, r^1.5) { drag: x -> r, label: "\${fixed(r, 2)} AU, \${fixed(r^1.5, 2)} years" }
}`

const kepler = await compileScene(keplerScene)

const fetalLines = `scene plane {
  x: [0, 10]
  y: [0, 11.67]
  aspect: equal
  axes: false
  image fig = (0, 0) { w: 10, h: 11.67, src: "/figures/fake.png", alt: "Fetal circulation from the book" }`

const fetal = await compileScene(`${fetalLines}
  callout at (5.6, 11.1) = "Ductus arteriosus" { to: (7.4, 9.4) }
  callout at (4.4, 7.6) = "Foramen ovale" { to: (6.2, 8.4) }
  callout at (3, 2.6) = "Ductus venosus" { to: (6.6, 5.6) }
}`)

const hotspot = await compileExercise(`hotspot {
  ask "Tap the **foramen ovale**."
  target circle (6.2, 8.4) { r: 0.8 }
  miss "That spot is not between the two atria. Look inside the heart, where blood crosses from right to left."
  hint "It is a hole in the wall between the right and left atrium."
  skill: "Fetal shunts"
}`, false, `${fetalLines}
}`)

const guess = await compileExercise(`quiz {
  ask "If a planet sits **twice as far** from the sun as Earth, is its year twice as long, more, or less?"
  - "Twice as long"
  * "More than twice"
  - "Less than twice"
}`, true)

const quiz = await compileExercise(`quiz {
  ask "Which law ties a planet's year to its distance from the sun?"
  - "Newton's first law" { why: "That one is about motion without a force. Which law talks about orbits?" }
  * "Kepler's third law"
  - "Hooke's law" { why: "That one is about springs. Which law talks about orbits?" }
  hint "Look for the law that names $T^2$ and $r^3$."
  skill: "Kepler's third law"
}`, false)

const numeric = await compileExercise(`numeric {
  ask "A probe orbits the sun at **4 AU**. How long is its year?"
  answer: 8
  expect: 4^1.5
  tolerance: 0.05
  unit: "years"
  wrong 64 "You cubed 4. What is left to do?"
  hint "Try it in two steps: cube the distance, then take the square root."
  skill: "Kepler's third law"
}`, false)

const arabicNumeric = await compileExercise(`numeric {
  ask "يدور مسبار حول الشمس على بعد $4$ وحدات فلكية. كم طول سنته؟"
  answer: 8
  expect: 4^1.5
  tolerance: 0.05
  unit: "سنوات"
  wrong 64 "رفعت 4 إلى القوة الثالثة. ما الخطوة التالية؟"
  hint "ارفع البعد إلى القوة الثالثة، ثم خذ الجذر التربيعي."
  skill: "قانون كبلر الثالث"
}`, false)

const match = await compileExercise(`match {
  ask "Match each drug to its class."
  pair "Metoprolol" -> "Beta blocker"
  pair "Lisinopril" -> "ACE inhibitor"
  pair "Furosemide" -> "Loop diuretic"
  pair "Warfarin" -> "Anticoagulant"
  decoy "Statin"
  miss "Lisinopril" -> "Beta blocker" "Look at the ending: -pril names an ACE inhibitor."
  hint "The ending of the name gives the class away."
  skill: "Drug classes"
}`, false)

const order = await compileExercise(`order {
  ask "Put the hand washing steps in order."
  item "Wet hands with water"
  item "Apply soap"
  item "Rub every surface for $20$ seconds"
  item "Rinse"
  item "Dry with a single-use towel"
  hint "Soap works on wet hands."
  skill: "Hand washing"
}`, false)

const sort = await compileExercise(`sort {
  ask "Which sign goes with which problem?"
  bin "Low blood sugar": ["Sweating", "Shaking", "Confusion"]
  bin "High blood sugar": ["Extreme thirst", "Frequent urination", "Fruity breath"]
  hint "Low sugar sets off the stress response."
  skill: "Blood sugar signs"
}`, false)

const table = await compileExercise(`table {
  ask "The dose is $15\\ \\text{mg/kg}$. Fill in each dose."
  header: ["Weight in kg", "Dose in mg"]
  rows: ["Child", "Teen", "Adult"]
  row: 10, blank(150) { wrong 25 "You added the numbers. The dose is per kg, so multiply." }
  row: 40, blank(600)
  row: 70, blank(1050)
  hint "Multiply the weight by $15$."
  skill: "Dose by weight"
}`, false)

const build = await compileExercise(`build {
  ask "Complete the drip rate formula."
  template: "Drops per minute $=$ ___ $\\times$ ___ $\\div$ ___"
  bank: ["volume in mL", "drop factor", "time in minutes", "time in hours"]
  answer: ["volume in mL", "drop factor", "time in minutes"]
  answer: ["drop factor", "volume in mL", "time in minutes"]
  miss "time in hours" "The rate is per minute, so the time has to be in minutes."
  hint "Drops per minute means something divided by minutes."
  skill: "Drip rate"
}`, false)

const mark = await compileExercise(`mark {
  ask "Tap every finding that needs action now."
  > BP [[88/50]], pulse [[124]], temperature 37.2 °C.
  > She feels [[cold and dizzy]]. She asks for her baby.
  miss "37.2 °C" "That is normal on the first day after birth."
  hint "Which numbers are far from normal for a new mother?"
  skill: "Postpartum warning signs"
}`, false)

const markLine = await compileExercise(`mark {
  ask "Tap the line where the working goes wrong."
  by: line
  > $2x + 3 = 11$
  > [[$2x = 14$]]
  > $x = 7$
  skill: "Solving linear equations"
}`, false)

const arabicMark = await compileExercise(`mark {
  ask "اضغط على كل علامة تحتاج إلى تدخل الآن."
  > الضغط [[88/50]]، النبض [[124]]، الحرارة 37.2 درجة.
  > تشعر [[بالبرد والدوار]]. تسأل عن طفلها.
  miss "37.2" "هذه حرارة طبيعية في اليوم الأول بعد الولادة."
  skill: "علامات الخطر بعد الولادة"
}`, false)

const arabicMatch = await compileExercise(`match {
  ask "صل كل دواء بمجموعته."
  pair "ميتوبرولول" -> "حاصرات بيتا"
  pair "ليسينوبريل" -> "مثبطات الإنزيم المحول"
  pair "فوروسيميد" -> "مدرات البول العروية"
  pair "وارفارين" -> "مضادات التخثر"
  decoy "الستاتينات"
  miss "ليسينوبريل" -> "حاصرات بيتا" "انظر إلى آخر الاسم: بريل تعني مثبط الإنزيم المحول."
  hint "آخر الاسم يدل على المجموعة."
  skill: "مجموعات الأدوية"
}`, false)

const arabicOrder = await compileExercise(`order {
  ask "رتب خطوات غسل اليدين."
  item "بلل اليدين بالماء"
  item "ضع الصابون"
  item "افرك كل الأسطح $20$ ثانية"
  item "اشطف اليدين"
  item "جفف بمنشفة لمرة واحدة"
  hint "الصابون يعمل على اليدين المبللتين."
  skill: "غسل اليدين"
}`, false)

const arabicSort = await compileExercise(`sort {
  ask "أي علامة تتبع أي حالة؟"
  bin "انخفاض السكر": ["التعرق", "الرجفة", "التشوش"]
  bin "ارتفاع السكر": ["العطش الشديد", "كثرة التبول", "رائحة نفس فاكهية"]
  hint "انخفاض السكر يطلق استجابة التوتر."
  skill: "علامات السكر"
}`, false)

const arabicTable = await compileExercise(`table {
  ask "أكمل الجدول للدالة $y = 2x + 1$."
  header: ["$x$", "$y$"]
  row: 1, blank(3) { wrong 2 "ضربت في $2$ فقط. ماذا بقي؟" }
  row: 2, blank(5)
  row: 3, blank(7)
  hint "عوض قيمة $x$ ثم أضف $1$."
  skill: "جدول قيم الدالة"
}`, false)

const arabicBuild = await compileExercise(`build {
  ask "أكمل قانون السرعة."
  template: "السرعة $v =$ ___ $\\div$ ___"
  bank: ["$d$", "$t$", "$a$", "$m$"]
  answer: ["$d$", "$t$"]
  miss "$a$" "التسارع ليس مسافة. ما الذي تقطعه في زمن؟"
  hint "السرعة مسافة في كل وحدة زمن."
  skill: "قانون السرعة"
}`, false)

const wordTable = await compileExercise(`table {
  ask "Tell engorgement from mastitis."
  header: ["", "Engorgement", "Mastitis"]
  bank: ["Day 3-4", "Week 2-3", "Both breasts", "One breast", "Only at night"]
  row: "When", blank("Day 3-4"), blank("Week 2-3")
  row: "Where", blank("Both breasts"), blank("One breast")
  row: "Fever", "None or low", blank(38.5) { wrong 37 "That is a normal temperature." }
  miss "Both breasts" "Mastitis is one red area."
  skill: "Breast problems after birth"
}`, false)

const arabicWordTable = await compileExercise(`table {
  ask "فرّق بين احتقان الثدي والتهابه."
  header: ["", "الاحتقان", "الالتهاب"]
  bank: ["اليوم 3-4", "الأسبوع 2-3", "الثديان معًا", "ثدي واحد"]
  row: "متى", blank("اليوم 3-4"), blank("الأسبوع 2-3")
  row: "أين", blank("الثديان معًا"), blank("ثدي واحد")
  miss "الثديان معًا" "الالتهاب منطقة حمراء في ثدي واحد."
  skill: "مشكلات الثدي بعد الولادة"
}`, false)

const caseLines = `scene plane {
  x: [0, 10]
  y: [0, 2]
  axes: false
  param hr = 118
  bool firm = false
  label at (0.5, 1) = "Pulse \${hr}"
  label at (5, 1) = "Fundus soft" { show: not firm }
  label at (5, 1) = "Fundus firm" { show: firm }
}`

const moves = await compileExercise(`moves {
  ask "Two hours after birth she soaks a pad in 15 minutes. What do you do?"
  from "Fundus soft, above the umbilicus."
  move "The fundus firms, but sits high and to the right." {
    * "Massage the fundus" { set: { firm: true, hr: 110 } }
    - "Recheck vitals in 15 minutes" { why: "Waiting lets the bleeding go on.", then: "15 minutes later: pulse 132.", set: { hr: 132 } }
  }
  move "Back to the midline. Bleeding slows." {
    * "Help her empty her bladder" { set: { hr: 100 } }
    - "Massage harder" { why: "It is firm already. A full bladder pushes it aside." }
  }
  skill: "Postpartum bleeding"
}`, false, caseLines)

const arabicMoves = await compileExercise(`moves {
  ask "بعد الولادة بساعتين تبلّل فوطة كاملة في 15 دقيقة. ماذا تفعلين؟"
  from "قاع الرحم رخو وفوق السرة."
  move "قاع الرحم يتماسك لكنه مرتفع ومائل لليمين." {
    * "دلّكي قاع الرحم" { set: { firm: true, hr: 110 } }
    - "أعيدي قياس العلامات بعد 15 دقيقة" { why: "الانتظار يترك النزيف مستمرًا.", then: "بعد 15 دقيقة: النبض 132.", set: { hr: 132 } }
  }
  move "عاد إلى المنتصف وقلّ النزيف." {
    * "ساعديها على إفراغ المثانة" { set: { hr: 100 } }
    - "دلّكي بقوة أكبر" { why: "الرحم متماسك. المثانة الممتلئة تدفعه جانبًا." }
  }
  skill: "نزيف ما بعد الولادة"
}`, false, caseLines.replace('"Pulse \${hr}"', '"النبض \${hr}"').replace('"Fundus soft"', '"الرحم رخو"').replace('"Fundus firm"', '"الرحم متماسك"'))

const example = await compileWorked(`worked "Solve $2x + 3 = 11$." {
  step "2x + 3 = 11" { why: "What we have." }
  step "2x = \\new{8}" { why: "Take $3$ from both sides, so $2x$ is alone." }
  step "x = \\new{4}" { why: "Halve both sides." }
  > So $x = 4$. Put it back: $2 \\times 4 + 3 = 11$.
}`, "Linear equations")

const arabicExample = await compileWorked(`worked "حل المعادلة $2x + 3 = 11$." {
  step "2x + 3 = 11" { why: "هذا ما لدينا." }
  step "2x = \\new{8}" { why: "نطرح $3$ من الطرفين ليبقى $2x$ وحده." }
  step "x = \\new{4}" { why: "نقسم الطرفين على $2$." }
  > إذن $x = 4$. نعوّض للتأكد: $2 \\times 4 + 3 = 11$.
}`, "المعادلات الخطية")

const blanks = await compileWorked(`worked "Solve $5x - 4 = 2x + 11$." {
  step "5x - 4 = 2x + 11" { why: "What we have." }
  step "\\new{3x} - 4 = 11" { why: "Take $2x$ from both sides, so $x$ is on one side only." }
  step "3x = \\new{15}" { why: "Add $4$ to both sides, which undoes the $-4$." }
  step "x = \\new{5}" { why: "Divide both sides by $3$." }
  > So $x = 5$. Both sides come to $21$.
}`, "Linear equations", [
  { step: 2, wrong: [{ line: "7x - 4 = 11", why: "You added the $2x$. What undoes a $+2x$ on the right?" }, { line: "3x - 4 = 13", why: "The $x$ terms went together, but the $11$ changed too." }] },
  { step: 3, wrong: [{ line: "3x = 7", why: "You took $4$ away. What undoes a $-4$?" }] },
])

const arabicBlanks = await compileWorked(`worked "حل المعادلة $5x - 4 = 2x + 11$." {
  step "5x - 4 = 2x + 11" { why: "هذا ما لدينا." }
  step "\\new{3x} - 4 = 11" { why: "نطرح $2x$ من الطرفين ليبقى $x$ في طرف واحد." }
  step "3x = \\new{15}" { why: "نضيف $4$ إلى الطرفين فتختفي $-4$." }
  step "x = \\new{5}" { why: "نقسم الطرفين على $3$." }
  > إذن $x = 5$. كلا الطرفين يساوي $21$.
}`, "المعادلات الخطية", [
  { step: 2, wrong: [{ line: "7x - 4 = 11", why: "جمعت $2x$. ما الذي يلغي $+2x$ في الطرف الأيمن؟" }, { line: "3x - 4 = 13", why: "جمعت حدود $x$ جيدًا، لكن $11$ تغيّر أيضًا." }] },
  { step: 3, wrong: [{ line: "3x = 7", why: "طرحت $4$. ما الذي يلغي $-4$؟" }] },
])

const alone = await compileExercise(`numeric {
  ask "A taxi costs 4 to start and 3 for each km. The ride cost 25. How many km was it?"
  answer: 7
  expect: (25 - 4) / 3
  unit: "km"
  hint "Write the ride as an equation with $x$ for the km."
  skill: "Linear equations"
}`, false)

const arabicAlone = await compileExercise(`numeric {
  ask "تبدأ أجرة التاكسي بـ 4 جنيهات، ثم 3 جنيهات لكل كيلومتر. دفعت 25 جنيهًا. كم كيلومترًا قطعت؟"
  answer: 7
  expect: (25 - 4) / 3
  unit: "كم"
  hint "اكتب الرحلة في معادلة، و$x$ عدد الكيلومترات."
  skill: "المعادلات الخطية"
}`, false)

const probes = [
  await compileExercise(`quiz {
  ask "What does $2x$ stand for?"
  * "Two of the number $x$"
  - "The number $x$ with 2 added" { why: "That would be $x + 2$. There is no plus sign here." }
  - "Twenty-something, like 25" { why: "$x$ is a number, not a digit. What sits between the 2 and the $x$?" }
  skill: "What 2x means"
}`, false),
  await compileExercise(`quiz {
  ask "A scale is level. You take 3 from the left side only. What does it do?"
  * "It tips to the right"
  - "It stays level" { why: "One side is lighter now." }
  skill: "Keeping both sides equal"
}`, false),
]

const arabicProbes = [
  await compileExercise(`quiz {
  ask "ماذا يعني $2x$؟"
  * "العدد $x$ مرتين"
  - "العدد $x$ مضافًا إليه 2" { why: "هذا $x + 2$، ولا توجد علامة جمع هنا." }
  - "عدد في العشرينات مثل 25" { why: "$x$ عدد كامل وليس رقمًا. ما العملية بين 2 و $x$؟" }
  skill: "معنى 2x"
}`, false),
  await compileExercise(`quiz {
  ask "ميزان متزن. رفعت 3 من الكفة اليسرى فقط. ماذا يحدث؟"
  * "يميل إلى اليمين"
  - "يبقى متزنًا" { why: "صارت إحدى الكفتين أخف." }
  skill: "تساوي الطرفين"
}`, false),
]

const chestPain = `scene flow {
  box pain = "Chest pain"
  box st = "ST raised"
  box nost = "No ST rise"
  box cath = "Cath lab now"
  box trop = "Troponin, then review"
  pain -> st
  pain -> nost
  st -> cath
  nost -> trop
}`

const path = await compileExercise(`hotspot {
  ask "His ECG shows ST rise in V1 to V4. Tap his way through the plan, in order."
  path: [pain, st, cath]
  miss "Read the ECG again: is the ST raised?"
  skill: "Chest pain triage"
}`, false, chestPain)

const arabicPath = await compileExercise(`hotspot {
  ask "تخطيط القلب يُظهر ارتفاع ST. اضغط على خطة علاجه بالترتيب."
  path: [pain, st, cath]
  miss "اقرأ التخطيط مرة أخرى: هل ارتفع ST؟"
  skill: "فرز ألم الصدر"
}`, false, chestPain.replace('"Chest pain"', '"ألم في الصدر"').replace('"ST raised"', '"ارتفاع ST"').replace('"No ST rise"', '"لا ارتفاع في ST"').replace('"Cath lab now"', '"قسطرة فورًا"').replace('"Troponin, then review"', '"تروبونين ثم مراجعة"'))

const bars = await compileExercise(`hotspot {
  ask "Tap the first month the ward met its target."
  target part falls_4
  miss "Find the first bar that ends inside the shaded target."
  skill: "Reading a bar chart"
}`, false, `scene plane {
  xlabel: "month"
  ylabel: "falls on the ward"
  band target { y: [0, 4], label: "target" }
  bars falls { "Jan": 9, "Feb": 7, "Mar": 5, "Apr": 3 }
}`)

const cellLines = `scene plane {
  x: [0, 10]
  y: [0, 7]
  axes: false
  aspect: equal
  circle cell = (5, 3.5) { r: 3.2 }
  circle nucleus = (4.4, 3.7) { r: 1.1, color: primary }
  circle mito = (6.8, 2.2) { r: 0.5, color: accent }
}`

const reach = await compileExercise(`reach {
  ask "Drag the planet to where its year is 8 years long."
  goal: { r: 4 }
  miss { r: [0.3, 3.95] } "Its year is still under 8 years there. Keep going out."
  hint "$T^2 = r^3$, so $r^3 = 64$."
  skill: "Kepler's third law"
}`, false, keplerScene)

const place = await compileExercise(`place {
  ask "Name the parts of the cell."
  pin "Nucleus" -> (4.4, 3.7)
  pin "Membrane" -> (1.8, 3.5)
  pin "Mitochondrion" -> (6.8, 2.2)
  decoy "Cell wall"
  miss "Cell wall" -> "Membrane" "Animal cells have no wall. What is the thin outer layer called?"
  skill: "Cell parts"
}`, false, cellLines)

const arabicPlace = await compileExercise(`place {
  ask "سمّ أجزاء الخلية."
  pin "النواة" -> (4.4, 3.7)
  pin "الغشاء الخلوي" -> (1.8, 3.5)
  pin "الميتوكوندريا" -> (6.8, 2.2)
  decoy "الجدار الخلوي"
  miss "الجدار الخلوي" -> "الغشاء الخلوي" "الخلية الحيوانية ليس لها جدار. ما اسم الطبقة الرقيقة الخارجية؟"
  skill: "أجزاء الخلية"
}`, false, cellLines)

const proteinFlow = `scene flow {
  box dna = "DNA in the nucleus"
  box copy = ?
  box read = ?
  box made = "A protein is made"
  dna -> copy -> read -> made
}`

const placeFlow = await compileExercise(`place {
  ask "Fill the two empty boxes."
  pin "mRNA carries a copy out" -> copy
  pin "A ribosome reads it" -> read
  decoy "DNA leaves the nucleus"
  miss "DNA leaves the nucleus" -> "mRNA carries a copy out" "DNA stays in the nucleus. Only a copy leaves."
  skill: "Protein synthesis"
}`, false, proteinFlow)

const arabicPlaceFlow = await compileExercise(`place {
  ask "املأ الصندوقين الفارغين."
  pin "نسخة mRNA تخرج" -> copy
  pin "الريبوسوم يقرؤها" -> read
  decoy "DNA يخرج من النواة"
  miss "DNA يخرج من النواة" -> "نسخة mRNA تخرج" "يبقى DNA في النواة. تخرج نسخة منه فقط."
  skill: "صنع البروتين"
}`, false, proteinFlow.replace('"DNA in the nucleus"', '"DNA في النواة"').replace('"A protein is made"', '"يُصنع البروتين"'))

type Pose = { guess?: boolean; probe?: boolean; number?: number; total?: number }

const keplerPlan = ["Kepler's first law", "Kepler's second law", "Kepler's third law", "Orbital period", "Orbital speed", "Escape velocity"]
const practicePlan = ["The Moon's orbit", "Geostationary orbit", "Transfer orbits", "Comets"]
const plans = new Map<string, string[]>()
const probed = new Map<string, number>()
const recalls = new Map<string, { left: string[]; text: string }>()

const conceptQuiz = (concept: string) =>
  compileExercise(`quiz {
  ask "A quick check on **${concept}**. Which line fits it?"
  * "The one from the lesson"
  - "Something else" { why: "Look back at the last scene." }
  skill: "${concept}"
}`, false)

async function plan(chat: string, turn: { stopped: boolean }, text: string) {
  const started = /<lesson_start>The learner pressed Start on "(.+?)"/.exec(text)?.[1]
  const next = !!started || text.includes("<next_lesson>")
  const base = next ? practicePlan : keplerPlan
  const concepts = /\breplan\b/.test(text) ? [...base.slice(0, 4), "Tidal locking"] : base
  await stream(chat, turn, next ? "Picking up where the last lesson stopped: all three laws are yours. This lesson puts them to work on real orbits." : "I read the chapter. Here is the plan for this lesson.")
  if (turn.stopped) return
  await sleep(400)
  plans.set(chat, concepts)
  out({ type: "planned", chat, plan: { title: started ?? (next ? "Kepler's laws in practice" : "Kepler's laws"), concepts: [...base, ...concepts.filter(c => !base.includes(c))].map(name => (concepts.includes(name) ? { name } : { name, dropped: true })) } })
  await sleep(900)
  if (/\breplan\b/.test(text)) out({ type: "text", chat, delta: "\n\n" })
  await stream(chat, turn, next ? "We start with the Moon. It takes about $27.3$ days to go round the Earth once." : "We start with the first law. A planet's orbit is an ellipse, and the sun sits at one focus.")
}

async function recallOne(chat: string, turn: { stopped: boolean }, text: string) {
  const asked = /<recall>\n([\s\S]*?)\n<\/recall>/.exec(text)?.[1]
  if (asked) recalls.set(chat, { left: [...asked.matchAll(/^"(.+)", from the lesson/gm)].map(found => found[1]!), text: text.replace(/<recall>[\s\S]*<\/recall>/, "") })
  const { left, text: opening } = recalls.get(chat)!
  const concept = left.shift()
  if (!concept) return plan(chat, turn, opening)
  await stream(chat, turn, asked ? "First, a few questions from earlier lessons." : "Right. The next one.")
  const compiled = await conceptQuiz(concept)
  if (turn.stopped || "error" in compiled) return
  out({ type: "exercise", chat, exercise: compiled.exercise, recall: true })
}

async function quizOn(chat: string, turn: { stopped: boolean }, which: string) {
  const concepts = plans.get(chat) ?? keplerPlan
  const concept = which === "off" ? "Ellipse foci" : concepts[Number(which) - 1] ?? concepts[0]
  await stream(chat, turn, `Your turn, on ${concept}.`)
  const compiled = await conceptQuiz(concept)
  if (turn.stopped || "error" in compiled) return
  out({ type: "drawing", chat })
  await sleep(500)
  out({ type: "exercise", chat, exercise: compiled.exercise })
}

const keplerCards = [
  {
    concept: "Kepler's third law",
    front: "Why does a planet twice as far from the sun take more than twice as long to go round it?",
    back: "$T^2 = r^3$, so $T = r^{3/2}$: doubling $r$ makes the year $2^{1.5} \\approx 2.83$ times longer.",
    versions: [
      { front: "A planet orbits at $4$ AU. How long is its year?", back: "$T = 4^{1.5} = 8$ years" },
      { front: "A planet orbits at $9$ AU. How long is its year?", back: "$T = 9^{1.5} = 27$ years" },
    ],
  },
  { concept: "Kepler's second law", front: "Where in its orbit does a planet move fastest, and why?", back: "Closest to the sun. The line to the sun sweeps equal areas in equal times, so when it is short the planet must move faster." },
  { concept: "Kepler's first law", front: "What shape is a planet's orbit, and where is the sun?", back: "An ellipse, with the sun at one focus, not at the centre." },
  { concept: "Escape velocity", front: "What does escape velocity depend on, and what doesn't change it?", back: "The planet's mass and how far you are from its centre. The mass of what escapes doesn't change it." },
]

async function wrapUp(chat: string, turn: { stopped: boolean }) {
  await stream(chat, turn, "Right. That was the last concept of this lesson: the three laws, the period, the speed and the escape velocity. Here are the cards worth keeping from it.")
  if (turn.stopped) return
  await sleep(400)
  out({ type: "cards", chat, cards: keplerCards })
  await stream(chat, turn, "Next comes using them on real orbits, the Moon and the planets.")
  await sleep(300)
  out({ type: "next", chat, title: "Kepler's laws in practice" })
}

async function changeCards(chat: string, turn: { stopped: boolean }) {
  await stream(chat, turn, "Done. The first card now asks why, and the escape velocity card is gone.")
  if (turn.stopped) return
  await sleep(300)
  out({ type: "cards", chat, cards: [{ ...keplerCards[0], front: "Why isn't a planet's year proportional to its distance from the sun?" }, keplerCards[1], keplerCards[2]] })
}

async function reviewCard(chat: string, turn: { stopped: boolean }, text: string) {
  const said = text.split("</review_card>")[1] ?? ""
  if (/fix|عدّل|عدل/i.test(said)) {
    await stream(chat, turn, "This card asks for two things at once. Here is one that asks for the reason only.")
    if (turn.stopped) return
    await sleep(400)
    return out({ type: "rewrite", chat, cards: [{ concept: "Kepler's third law", front: "Why isn't a planet's year proportional to its distance from the sun?", back: "$T^2 = r^3$, so the year grows faster than the distance." }] })
  }
  if (/again|من جديد/i.test(said)) return quizOn(chat, turn, "1")
  await stream(chat, turn, "Good question. The card asks for the reason, not the number: the year grows faster than the distance because $T = r^{3/2}$.")
}

async function draftCard(chat: string) {
  await sleep(900)
  out({ type: "rewrite", chat, cards: [keplerCards[0]] })
}

async function pastCards(chat: string, turn: { stopped: boolean }, text: string) {
  const lessons = [...text.matchAll(/\(id ([0-9a-z-]+)\)/g)].map(found => found[1])
  await stream(chat, turn, `I went through ${lessons.length} past lessons. Here are the cards worth keeping.`)
  if (turn.stopped) return
  await sleep(400)
  out({ type: "cards", chat, cards: lessons.flatMap((lesson, i) => keplerCards.slice(i % 2, (i % 2) + 2).map(card => ({ ...card, lesson }))) })
}

async function syllabus(msg: any) {
  await sleep(1500)
  if (process.env.SKYRA_FAKE_SYLLABUS === "problem") return out({ type: "syllabus", subject: msg.subject, problem: "unknown" })
  const books = process.env.SKYRA_FAKE_SYLLABUS === "empty" ? [] : readdirSync(msg.folder).filter(name => /\.pdf$/i.test(name) && !name.includes("درجات"))
  const lessons = books.flatMap((file, book) =>
    Array.from({ length: 2 + (book % 2) }, (_, part) => ({ title: `${file.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ")}, part ${part + 1}`, unit: `Unit ${book + 1}`, file, from: 1 + part * 12, to: 12 + part * 12 })),
  )
  out({ type: "syllabus", subject: msg.subject, lessons })
}

const row = (key: string, title: string, summary: string | null = null) => ({ key, title, summary })
const mathlyCourses = [
  {
    id: "alg",
    name: "Algebra basics",
    summary: "Equations, lines and their graphs.",
    lang: "en",
    subject: "math",
    units: [
      { name: "Linear equations", lessons: [row("lin-1", "Balancing an equation", "Do the same to both sides."), row("lin-2", "Two-step equations"), row("lin-3", "Equations with brackets")] },
      { name: "Lines and graphs", lessons: [row("slope", "Slope", "How steep a line is."), row("intercept", "The y-intercept", "Where a line crosses the y-axis."), row("graph", "Graphing a line")] },
    ],
  },
  { id: "motion", name: "Motion", summary: "Speed, velocity and acceleration.", lang: "en", subject: "physics", units: [{ name: "Describing motion", lessons: [row("speed", "Speed"), row("velocity", "Velocity")] }] },
  { id: "atoms", name: "Atoms and bonds", summary: null, lang: "en", subject: "chemistry", units: [{ name: "Inside the atom", lessons: [row("atom", "Protons, neutrons and electrons")] }] },
  {
    id: "jabr",
    name: "أساسيات الجبر",
    summary: "المعادلات والمستقيمات ورسمها.",
    lang: "ar",
    subject: "math",
    units: [{ name: "المستقيمات", lessons: [row("ar-slope", "الميل", "مدى انحدار المستقيم."), row("ar-intercept", "نقطة التقاطع مع محور y")] }],
  },
]

function mathlyCatalog(course?: string) {
  if (!course) return { count: mathlyCourses.length, courses: mathlyCourses.map(({ units, ...about }) => ({ ...about, part: null, units: units.length, lessons: units.flatMap(unit => unit.lessons).length })) }
  const found = mathlyCourses.find(entry => entry.id === course)
  if (!found) return null
  const { units, ...about } = found
  return { course: { ...about, part: null }, units }
}

async function askMathly(msg: any) {
  if (msg.op === "status") return out({ type: "mathly", state: mathlyIn ? "signed_in" : "signed_out" })
  if (msg.op === "signout") {
    mathlyIn = false
    return out({ type: "mathly", state: "signed_out" })
  }
  if (msg.op === "signin") {
    await sleep(1500)
    mathlyIn = true
    return out({ type: "mathly", state: "signed_in" })
  }
  if (msg.op === "catalog") {
    await sleep(600)
    const catalog = mathlyCatalog(msg.course || undefined)
    out({ type: "mathly", id: msg.id, ...(catalog ? { catalog } : { problem: "unknown" }) })
  }
}

const slope = await compileScene(`scene plane {
  x: [-1, 5]
  y: [-1, 5]
  grid
  param m = 1 { range: [-2, 2], step: 0.5 }
  slider m
  curve line = m * x
  point step = (1, m) { label: "\${fixed(m, 1)}" }
}`)

const slopeQuiz = await compileExercise(`quiz {
  ask "A line rises **6** for every **2** to the right. What is its slope?"
  * "3"
  - "12" { why: "That is rise times run. Which one do you divide by?" }
  - "1/3" { why: "That is run over rise. Slope is rise over run." }
  skill: "Slope"
}`, false)

const arabicSlopeQuiz = await compileExercise(`quiz {
  ask "يرتفع مستقيم **6** وحدات لكل **2** إلى اليمين. ما ميله؟"
  * "3"
  - "12" { why: "هذا الارتفاع ضرب الإزاحة. على أيهما تقسم؟" }
  - "1/3" { why: "هذا الإزاحة على الارتفاع. الميل هو الارتفاع على الإزاحة." }
  skill: "الميل"
}`, false)

async function mathlyLesson(chat: string, turn: { stopped: boolean }, inArabic: boolean) {
  await stream(chat, turn, inArabic
    ? "يبدأ درس Mathly بتعريف الميل. لنبدأ بالصورة بدلاً من ذلك. حرّك المنزلق وراقب كيف يميل المستقيم كلما تغيّر $m$."
    : "Mathly's lesson opens with the definition. Let's start with the picture instead. Move the slider and watch the line tilt as $m$ changes.")
  if (turn.stopped || !("scene" in slope)) return
  out({ type: "drawing", chat })
  await sleep(600)
  out({ type: "scene", chat, scene: slope.scene, title: inArabic ? "الارتفاع على الإزاحة" : "Rise over run" })
  await sleep(300)
  await stream(chat, turn, inArabic
    ? "عند $m = 2$ يرتفع المستقيم وحدتين لكل خطوة إلى اليمين. هذا العدد هو الميل. جرّب هذا السؤال، وهو من Mathly كما هو."
    : "At $m = 2$ the line goes up 2 for every step to the right. That number is the slope. Try this one, straight from Mathly.")
  const compiled = inArabic ? arabicSlopeQuiz : slopeQuiz
  if (turn.stopped || "error" in compiled) return
  out({ type: "drawing", chat })
  await sleep(500)
  out({ type: "exercise", chat, exercise: compiled.exercise })
}

type ExamQuestion = { concept: string; kind: "card" | "pad" | "text"; ask: string; card?: any; answer?: RegExp; explain: string }
type ExamRun = { count: number; difficulty: string; asked: number; marks: { concept: string; result: string }[]; pending?: ExamQuestion }
const exams = new Map<string, ExamRun>()
const languages = new Map<string, string>()

const examCards = {
  first: await compileExercise(`quiz {
  ask "Where does the sun sit in a planet's orbit?"
  - "At the centre of the ellipse"
  * "At one focus of the ellipse"
  - "On the ellipse itself"
  skill: "Kepler's first law"
}`, false),
  third: await compileExercise(`numeric {
  ask "A probe orbits the sun at **4 AU**. How long is its year?"
  answer: 8
  expect: 4^1.5
  tolerance: 0.05
  unit: "years"
  skill: "Kepler's third law"
}`, false),
  escape: await compileExercise(`quiz {
  ask "How does escape speed compare with the speed of a circular orbit at the same height?"
  * "About 1.41 times faster"
  - "The same speed"
  - "Twice as fast"
  skill: "Escape velocity"
}`, false),
  arFirst: await compileExercise(`quiz {
  ask "أين تقع الشمس في مدار الكوكب؟"
  - "في مركز القطع الناقص"
  * "في إحدى بؤرتي القطع الناقص"
  - "على القطع الناقص نفسه"
  skill: "قانون كبلر الأول"
}`, false),
  arThird: await compileExercise(`numeric {
  ask "يدور مسبار حول الشمس على بعد $4$ وحدات فلكية. كم طول سنته؟"
  answer: 8
  expect: 4^1.5
  tolerance: 0.05
  unit: "سنوات"
  skill: "قانون كبلر الثالث"
}`, false),
  arEscape: await compileExercise(`quiz {
  ask "كيف تقارن سرعة الإفلات بسرعة المدار الدائري على الارتفاع نفسه؟"
  * "أسرع بنحو 1.41 مرة"
  - "السرعة نفسها"
  - "أسرع بمرتين"
  skill: "سرعة الإفلات"
}`, false),
}

const examQuestions: ExamQuestion[] = [
  { concept: "Kepler's first law", kind: "card", ask: "", card: examCards.first, explain: "The idea here is Kepler's first law (page 82): an orbit is an ellipse, and the sun sits at one of its two foci, not at the centre.\n\nStep by step:\n1. An ellipse has two foci on its long axis.\n2. The sun takes one focus, the other one is empty.\n3. So the planet's distance from the sun changes along the orbit." },
  { concept: "Orbital period", kind: "pad", ask: "A planet orbits at $9$ AU. How long is its year? Work it out on the pad, then press Check my work.", explain: "Your setup is right, $T^2 = r^3$. Line 2 is where it goes off.\n\nStep by step:\n1. $T^2 = 9^3 = 729$\n2. $T = \\sqrt{729} = 27$\n3. Its year is $27$ Earth years." },
  { concept: "Kepler's third law", kind: "card", ask: "", card: examCards.third, explain: "The idea is Kepler's third law (page 84): $T^2 = r^3$, with $T$ in years and $r$ in AU.\n\nStep by step:\n1. Cube the distance: $4^3 = 64$.\n2. That is $T^2$, so $T = \\sqrt{64}$.\n3. $T = 8$ years." },
  { concept: "Kepler's second law", kind: "text", ask: "In one sentence: why does a planet move faster when it is close to the sun?", answer: /area|equal/i, explain: "The idea is Kepler's second law (page 83): the line from the sun to the planet sweeps equal areas in equal times.\n\nStep by step:\n1. Near the sun that line is short.\n2. To sweep the same area in the same time, the planet has to cover more of its orbit.\n3. So it moves faster there." },
  { concept: "Escape velocity", kind: "card", ask: "", card: examCards.escape, explain: "The idea is escape speed (page 91): $v_{esc} = \\sqrt{2}\\,v_{orbit}$ at the same height.\n\nStep by step:\n1. A circular orbit needs $v = \\sqrt{GM/r}$.\n2. Escaping needs $v = \\sqrt{2GM/r}$.\n3. The ratio is $\\sqrt{2} \\approx 1.41$." },
]

const arabicExamQuestions: ExamQuestion[] = [
  { concept: "قانون كبلر الأول", kind: "card", ask: "", card: examCards.arFirst, explain: "الفكرة هنا قانون كبلر الأول (صفحة 82): المدار قطع ناقص، والشمس في إحدى بؤرتيه لا في مركزه.\n\nخطوة بخطوة:\n1. للقطع الناقص بؤرتان على محوره الأكبر.\n2. تشغل الشمس إحداهما وتبقى الأخرى فارغة.\n3. لذلك يتغير بعد الكوكب عن الشمس على طول المدار." },
  { concept: "زمن الدورة", kind: "pad", ask: "يدور كوكب على بعد $9$ وحدات فلكية. كم طول سنته؟ حلّها على اللوح، ثم اضغط تحقق من حلي.", explain: "بدايتك صحيحة، $T^2 = r^3$. السطر 2 هو حيث يبتعد الحل.\n\nخطوة بخطوة:\n1. $T^2 = 9^3 = 729$\n2. $T = \\sqrt{729} = 27$\n3. سنته $27$ سنة أرضية." },
  { concept: "قانون كبلر الثالث", kind: "card", ask: "", card: examCards.arThird, explain: "الفكرة قانون كبلر الثالث (صفحة 84): $T^2 = r^3$ حيث $T$ بالسنوات و $r$ بالوحدات الفلكية.\n\nخطوة بخطوة:\n1. ارفع البعد للقوة الثالثة: $4^3 = 64$.\n2. هذا هو $T^2$، إذن $T = \\sqrt{64}$.\n3. $T = 8$ سنوات." },
  { concept: "قانون كبلر الثاني", kind: "text", ask: "في جملة واحدة: لماذا يتحرك الكوكب أسرع عندما يقترب من الشمس؟", answer: /مساح|متساوي/, explain: "الفكرة قانون كبلر الثاني (صفحة 83): الخط بين الشمس والكوكب يمسح مساحات متساوية في أزمنة متساوية.\n\nخطوة بخطوة:\n1. قرب الشمس يكون هذا الخط قصيراً.\n2. ليمسح المساحة نفسها في الزمن نفسه، يقطع الكوكب جزءاً أكبر من مداره.\n3. لذلك يتحرك أسرع هناك." },
  { concept: "سرعة الإفلات", kind: "card", ask: "", card: examCards.arEscape, explain: "الفكرة سرعة الإفلات (صفحة 91): $v_{esc} = \\sqrt{2}\\,v_{orbit}$ على الارتفاع نفسه.\n\nخطوة بخطوة:\n1. المدار الدائري يحتاج $v = \\sqrt{GM/r}$.\n2. الإفلات يحتاج $v = \\sqrt{2GM/r}$.\n3. النسبة $\\sqrt{2} \\approx 1.41$." },
]

const inArabicExam = (chat: string) => languages.get(chat) === "ar"

function resumeExam(chat: string, exam: { count: number; difficulty: string }): ExamRun {
  let messages: any[] = []
  try {
    messages = JSON.parse(readFileSync(`${process.env.SKYRA_DATA}/chats/${chat}.json`, "utf8")).messages ?? []
  } catch {}
  const marks = messages.filter(message => message.role === "mark").map(message => ({ concept: message.concept, result: message.result }))
  const run: ExamRun = { count: exam.count, difficulty: exam.difficulty, asked: marks.length, marks }
  if (messages.some(message => message.role === "agent") && marks.length < exam.count && !messages.some(message => message.role === "exam_done")) {
    run.pending = (inArabicExam(chat) ? arabicExamQuestions : examQuestions)[marks.length % examQuestions.length]
    run.asked += 1
  }
  return run
}

async function askExamQuestion(chat: string, turn: { stopped: boolean }, run: ExamRun) {
  const number = run.asked + 1
  const arabic = inArabicExam(chat)
  const question = (arabic ? arabicExamQuestions : examQuestions)[run.asked % examQuestions.length]
  run.asked = number
  run.pending = question
  const heading = arabic ? `السؤال ${number} من ${run.count}.` : `Question ${number} of ${run.count}.`
  await stream(chat, turn, question.ask ? `${heading} ${question.ask}` : heading)
  if (turn.stopped || question.kind !== "card" || "error" in question.card) return
  out({ type: "drawing", chat })
  await sleep(500)
  out({ type: "exercise", chat, exercise: question.card.exercise, number, total: run.count })
}

async function startExam(chat: string, turn: { stopped: boolean }, run: ExamRun) {
  await stream(chat, turn, inArabicExam(chat)
    ? "بحثت عن امتحانات سابقة في مجلدك ولم أجد شيئاً، فالأسئلة من الكتاب. سؤال واحد في كل مرة."
    : "I looked for past papers in your folder and found none, so the questions come from the book. One question at a time.")
  if (turn.stopped) return
  out({ type: "text", chat, delta: "\n\n" })
  await askExamQuestion(chat, turn, run)
}

async function markExam(chat: string, turn: { stopped: boolean }, run: ExamRun, result: "right" | "partly" | "wrong") {
  const question = run.pending
  if (!question) return
  run.pending = undefined
  run.marks.push({ concept: question.concept, result })
  out({ type: "exam_mark", chat, number: run.asked, total: run.count, result, concept: question.concept })
  await sleep(400)
  const arabic = inArabicExam(chat)
  if (result !== "right") await stream(chat, turn, question.explain)
  if (turn.stopped) return
  if (run.asked < run.count) {
    if (result !== "right") out({ type: "text", chat, delta: "\n\n" })
    return askExamQuestion(chat, turn, run)
  }
  const weak = [...new Set(run.marks.filter(mark => mark.result !== "right").map(mark => mark.concept))]
  if (result !== "right") out({ type: "text", chat, delta: "\n\n" })
  await stream(chat, turn, arabic ? "كان هذا آخر سؤال. دوّنت المفاهيم التي تحتاج إلى مراجعة للمرة القادمة." : "That was the last question. I noted the concepts that need another look for next time.")
  if (turn.stopped) return
  await sleep(300)
  out({ type: "exam_done", chat, right: run.marks.filter(mark => mark.result === "right").length, partly: run.marks.filter(mark => mark.result === "partly").length, total: run.count, weak })
}

async function answerExam(chat: string, turn: { stopped: boolean }, run: ExamRun, text: string) {
  const question = run.pending!
  if (text.includes("<exercise_result>")) return markExam(chat, turn, run, /"result":"right"/.test(text) ? "right" : "wrong")
  if (question.kind === "text") return markExam(chat, turn, run, question.answer!.test(text) ? "right" : "wrong")
  if (question.kind === "pad" && /=/.test(text)) return markExam(chat, turn, run, /\b27\b/.test(text) ? "right" : "partly")
  await stream(chat, turn, inArabicExam(chat) ? `سؤال جيد، نعود إليه بعد الامتحان. السؤال ${run.asked} ما زال ينتظرك.` : `A fair question. We can come back to it after the exam. Question ${run.asked} is still waiting for you.`)
}

async function examCheck(chat: string, lines: number, run: ExamRun) {
  const turn = { stopped: false }
  running.set(chat, turn)
  await sleep(2000)
  const wrong = lines >= 2 ? 2 : null
  await stream(chat, turn, inArabicExam(chat) ? "قرأت حلك على اللوح." : "I read your working on the pad.")
  if (!turn.stopped) out({ type: "pad", chat, wrong })
  await sleep(300)
  if (!turn.stopped) await markExam(chat, turn, run, wrong ? "partly" : "right")
  running.delete(chat)
  out({ type: "done", chat, session: sessionOf(chat) })
}

const exercises: [RegExp, typeof guess, Pose][] = [
  [/\bworked\b/i, example, {}],
  [/مثال/, arabicExample, {}],
  [/\bblanks?\b/i, blanks, {}],
  [/فراغ/, arabicBlanks, {}],
  [/\bprobe\b/i, probes[0]!, { probe: true }],
  [/سؤال سريع/, arabicProbes[0]!, { probe: true }],
  [/\breach\b/i, reach, {}],
  [/\bplace flow\b/i, placeFlow, {}],
  [/\bplace\b/i, place, {}],
  [/الصندوقين/, arabicPlaceFlow, {}],
  [/ضع/, arabicPlace, {}],
  [/\bword table\b/i, wordTable, {}],
  [/جدول كلمات/, arabicWordTable, {}],
  [/\bcase\b/i, moves, {}],
  [/حالة/, arabicMoves, {}],
  [/\bpath\b/i, path, {}],
  [/مسار/, arabicPath, {}],
  [/\bbars\b/i, bars, {}],
  [/\bhotspot\b/i, hotspot, {}],
  [/\bmark by line\b/i, markLine, {}],
  [/\bmark\b/i, mark, {}],
  [/علّم|علم/, arabicMark, {}],
  [/\bmatch\b/i, match, { number: 1, total: 5 }],
  [/\border\b/i, order, { number: 2, total: 5 }],
  [/\bsort\b/i, sort, { number: 3, total: 5 }],
  [/\btable\b/i, table, { number: 4, total: 5 }],
  [/\bbuild\b/i, build, { number: 5, total: 5 }],
  [/صل كل/, arabicMatch, {}],
  [/رتب/, arabicOrder, {}],
  [/صنف/, arabicSort, {}],
  [/جدول/, arabicTable, {}],
  [/أكمل/, arabicBuild, {}],
  [/guess|خمن/i, guess, { guess: true }],
  [/quiz/i, quiz, { number: 1, total: 2 }],
  [/تمرين/, arabicNumeric, {}],
  [/exercise|number/i, numeric, { number: 2, total: 2 }],
]

async function stream(chat: string, turn: { stopped: boolean }, body: string) {
  for (const word of body.split(/(?<=\s)/)) {
    if (turn.stopped) break
    out({ type: "text", chat, delta: word })
    await sleep(25 + Math.random() * 35)
  }
}

async function reply(chat: string, text: string) {
  const turn = { stopped: false, steers: [] as { id: string; text: string }[] }
  running.set(chat, turn)
  await sleep(/\bslow\b/.test(text) ? 17_000 : 900)
  const failing = /\bfail:(\w+)/.exec(text)?.[1]
  if (failing) {
    running.delete(chat)
    out({ type: "error", chat, kind: failing, message: "fake", ...(failing === "limit" ? { resetsAt: new Date(Date.now() + 2 * 3600_000).toISOString() } : {}) })
    return out({ type: "done", chat, session: sessionOf(chat) })
  }
  if (folders.has(chat)) {
    out({ type: "reading", chat, page: 2 })
    await sleep(1500)
  }
  const inArabic = /[؀-ۿ]/.test(text)
  const exam = exams.get(chat)
  const examAsked = !exam && /\bexam\b|امتحان/i.test(text) && !text.startsWith("<")
  if (examAsked) exams.set(chat, { count: 5, difficulty: "hard", asked: 0, marks: [] })
  const picked = exercises.find(([pattern]) => pattern.test(text))
  const asked = /\bask (\d+|off)\b/.exec(text)?.[1]
  const handoff = /<handoff>\n(.*)\n[\s\S]*<\/handoff>/.exec(text)?.[1]
  if (text.includes("<didnt_click>")) await findGap(chat, turn, inArabic)
  else if (/"worked":"|"probe":true/.test(text)) await afterHelp(chat, turn, inArabic, text)
  else if (text.includes("<start_exam>") || examAsked) await startExam(chat, turn, exams.get(chat)!)
  else if (exam?.pending) await answerExam(chat, turn, exam, text)
  else if (handoff) await stream(chat, turn, `${opened.get(chat)?.provider} here. The app told me: "${handoff}" Then it handed me ${text.split("</handoff>")[0].split("\n\n").length - 1} more parts.`)
  else if (text.includes("<past_lessons>")) await pastCards(chat, turn, text)
  else if (text.includes("<review_card>")) await reviewCard(chat, turn, text)
  else if (text.includes("<draft_card>")) await draftCard(chat)
  else if (/\bcards?\b/.test(text) && !text.startsWith("<")) await changeCards(chat, turn)
  else if (text.includes('"plan_complete":true')) await wrapUp(chat, turn)
  else if (text.includes("<recall>") || text.includes('"recall":true')) await recallOne(chat, turn, text)
  else if (text.includes("<exercise_result>")) await react(chat, turn, text)
  else if (text.includes("<mathly_start>")) await mathlyLesson(chat, turn, /[؀-ۿ]/.test(bound.get(chat)?.title ?? ""))
  else if (folders.has(chat) && (text.includes("<next_lesson>") || text.includes("<lesson_start>") || /\b(re)?plan\b/.test(text))) await plan(chat, turn, text)
  else if (asked) await quizOn(chat, turn, asked)
  else if (/\bfigure\b/i.test(text)) await showFigure(chat, turn)
  else if (picked) await pose(chat, turn, inArabic, picked[1], picked[2])
  else await lesson(chat, turn, inArabic)
  if (folders.has(chat) && !exams.has(chat)) out({ type: "place", chat, page: 2, topic: "Kepler's laws" })
  for (let steer; !turn.stopped && (steer = turn.steers.shift()); ) {
    out({ type: "steered", chat, id: steer.id })
    await sleep(700)
    await stream(chat, turn, `Sure. Taking that on board: "${steer.text}". Here is the same idea, said another way.`)
  }
  const late = /\blate:(\w+)/.exec(text)?.[1]
  if (late) {
    await sleep(4000)
    if (late === "crash") process.exit(3)
    out({ type: "error", chat, kind: late, message: "fake" })
    await sleep(600)
  }
  running.delete(chat)
  out({ type: "done", chat, session: sessionOf(chat) })
}

function sessionOf(chat: string) {
  return opened.get(chat)?.session ?? `fake-${chat}`
}

async function streamFile(chat: string, turn: { stopped: boolean }, path: string) {
  const body = await Bun.file(path).text()
  for (let at = 0; at < body.length && !turn.stopped; at += 30) {
    out({ type: "text", chat, delta: body.slice(at, at + 30) })
    await sleep(30)
  }
}

async function lesson(chat: string, turn: { stopped: boolean }, inArabic: boolean) {
  if (process.env.SKYRA_FAKE_REPLY) return streamFile(chat, turn, process.env.SKYRA_FAKE_REPLY)
  await stream(chat, turn, inArabic ? arabic : english)
  if (turn.stopped || !("scene" in kepler)) return
  out({ type: "drawing", chat })
  await sleep(700)
  out({ type: "scene", chat, scene: kepler.scene, title: inArabic ? "البعد عن الشمس وطول السنة" : "Distance from the sun and length of the year" })
  await sleep(300)
  await stream(chat, turn, inArabic ? arabicAfter : englishAfter)
}

function react(chat: string, turn: { stopped: boolean }, text: string) {
  const right = /"result":"right"|"matches_your_answer":true/.test(text)
  return stream(chat, turn, right ? "Right. At twice the distance the year is about **2.8 times** as long, because $T^2 = r^3$." : "Not quite. Drag the planet to 2 AU, read the year, then guess again.")
}

function findGap(chat: string, turn: { stopped: boolean }, inArabic: boolean) {
  probed.set(chat, 1)
  return pose(chat, turn, inArabic, (inArabic ? arabicProbes : probes)[0], { probe: true }, inArabic ? "لا بأس. لنعرف أين توقفت الفكرة، بسؤال قصير." : "That's fine. Let's find where it breaks, with one short question.")
}

function afterHelp(chat: string, turn: { stopped: boolean }, inArabic: boolean, text: string) {
  const clean = text.includes('"result":"right"')
  const say = (english: string, arabic: string) => (inArabic ? arabic : english)
  if (text.includes('"worked":"example"')) return pose(chat, turn, inArabic, inArabic ? arabicBlanks : blanks, {}, say("The same kind of equation, with $x$ on both sides. Pick the lines that are missing.", "النوع نفسه من المعادلات، و$x$ في الطرفين. اختر السطور الناقصة."))
  if (text.includes('"worked":"blanks"') && clean) return pose(chat, turn, inArabic, inArabic ? arabicAlone : alone, {}, say("Now one on your own.", "والآن واحدة وحدك."))
  if (text.includes('"worked":"blanks"')) return pose(chat, turn, inArabic, inArabic ? arabicBlanks : blanks, {}, say("Adding $4$ undoes the $-4$, so $3x$ is left alone. Once more.", "إضافة $4$ تلغي $-4$ فيبقى $3x$ وحده. مرة أخرى."))
  if (!clean) return stream(chat, turn, say("That is the missing piece. If one bag holds $x$ apples, two bags hold $x + x$, and we write that $2x$.", "هذه هي القطعة الناقصة. إذا كان في الكيس $x$ تفاحة، ففي كيسين $x + x$، ونكتبها $2x$."))
  const count = probed.get(chat) ?? 1
  probed.set(chat, count + 1)
  if (count === 1) return pose(chat, turn, inArabic, (inArabic ? arabicProbes : probes)[1], { probe: true }, say("That part holds. One more.", "هذا الجزء ثابت. سؤال آخر."))
  return pose(chat, turn, inArabic, inArabic ? arabicExample : example, {}, say("Both hold. Let's go another way, one line at a time.", "كلاهما ثابت. لنأخذ طريقًا آخر، سطرًا سطرًا."))
}

async function pose(chat: string, turn: { stopped: boolean }, inArabic: boolean, compiled: any, extra: Pose, said?: string) {
  if (said) await stream(chat, turn, said)
  else if (extra.guess) await stream(chat, turn, "Before I show you, make a guess.")
  else if (compiled.exercise?.kind === "worked") await stream(chat, turn, inArabic ? "انظر إلى هذه، سطرًا سطرًا." : "Look at this one, line by line.")
  else if (extra.probe) await stream(chat, turn, inArabic ? "سؤال قصير أولًا." : "One short question first.")
  else await stream(chat, turn, inArabic ? "دورك. استخدم القانون الذي وجدته للتو." : "Your turn. Use the law you just found.")
  if (turn.stopped || "error" in compiled) return
  out({ type: "drawing", chat })
  await sleep(500)
  out({ type: "exercise", chat, exercise: compiled.exercise, ...(compiled.scene ? { scene: compiled.scene } : {}), ...extra })
}

async function showFigure(chat: string, turn: { stopped: boolean }) {
  await stream(chat, turn, "Here is the figure from page 4 of your book, with the three shunts marked.")
  if (turn.stopped || !("scene" in fetal)) return
  out({ type: "drawing", chat })
  await sleep(500)
  out({ type: "scene", chat, scene: fetal.scene, title: "Fetal circulation" })
}

async function photoReply(chat: string, working: boolean) {
  const turn = { stopped: false }
  running.set(chat, turn)
  await sleep(1500)
  await stream(chat, turn, working ? "I read your working. The first line is right." : "This one is about Kepler's third law. Which part stops you, the power or the root?")
  if (working && !turn.stopped) {
    out({ type: "photo_mark", chat, box: [0.1, 0.42, 0.72, 0.56] })
    await sleep(600)
    await stream(chat, turn, "\n\nLook at the boxed line. You wrote $4^3 = 12$. What is $4 \\times 4 \\times 4$?")
  }
  running.delete(chat)
  out({ type: "done", chat, session: sessionOf(chat) })
}

async function checkReply(chat: string, lines: number) {
  const turn = { stopped: false }
  running.set(chat, turn)
  await sleep(2500)
  const wrong = lines >= 2 ? 2 : null
  await stream(chat, turn, wrong ? "I read your working on the pad. The first line is right." : "I read your working on the pad. Every line is right.")
  if (!turn.stopped) out({ type: "pad", chat, wrong })
  if (wrong && !turn.stopped) {
    await sleep(600)
    await stream(chat, turn, "This is the first step that goes off. You wrote $4^3 = 12$. What is $4 \\times 4 \\times 4$?\n\nFix that line and the rest follows. I'm not giving you the final answer.")
  }
  running.delete(chat)
  out({ type: "done", chat, session: sessionOf(chat) })
}

const every = ["low", "medium", "high", "xhigh", "max"]
const models = {
  claude: [
    { id: "opus", name: "Opus 5.5", efforts: every, defaultEffort: null },
    { id: "fable", name: "Fable 5.2", efforts: every, defaultEffort: null },
    { id: "sonnet", name: "Sonnet 5.5", efforts: every, defaultEffort: null },
    { id: "haiku", name: "Haiku 5.5", efforts: every, defaultEffort: null },
    { id: "claude-haiku-4-5-20251001", name: "Haiku 4.5", efforts: [], defaultEffort: null },
  ],
  codex: [
    { id: "gpt-6-luna", name: "GPT-6-Luna", efforts: every, defaultEffort: "medium" },
    { id: "gpt-5.6-luna", name: "GPT-5.6-Luna", efforts: every, defaultEffort: "medium" },
  ],
  agy: [
    { id: "gemini-4-neon", name: "Gemini 4 Neon", efforts: ["low", "medium", "high", "xhigh"], defaultEffort: "high" },
    { id: "gemini-4-carbon", name: "Gemini 4 Carbon", efforts: ["low", "medium", "high"], defaultEffort: "high" },
    { id: "gemini-pro-orchestrator-neon", name: "Orchestrator (Neon)", efforts: [], defaultEffort: null },
    { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", efforts: ["low", "medium", "high"], defaultEffort: "high" },
  ],
}
const agents: Record<string, string | undefined> = { claude: process.env.SKYRA_FAKE_AGENT, codex: process.env.SKYRA_FAKE_CODEX, agy: process.env.SKYRA_FAKE_AGY }

const appearing = process.env.SKYRA_FAKE_APPEAR
let looks = 0

function hello() {
  const providers = Object.entries(agents).map(([id, state]) => ({ id, path: state === "missing" ? null : "fake", version: state === "missing" ? null : "fake", signedIn: !state }))
  out({ type: "hello", providers: [...providers, { id: "api", path: "", version: null, signedIn: false }] })
  for (const { id, signedIn } of providers) if (signedIn) out({ type: "models", provider: id, models: models[id as keyof typeof models] })
}

hello()

for await (const line of console) {
  if (!line.trim()) continue
  const msg = JSON.parse(line)
  if (msg.type === "look" && appearing && agents[appearing] === "missing" && ++looks >= 2) {
    agents[appearing] = "signed_out"
    hello()
  }
  if (msg.type === "check" || msg.type === "signin") {
    if (msg.type === "signin") agents[msg.provider ?? "claude"] = undefined
    hello()
  }
  if (msg.type === "check_pad" && exams.get(msg.chat)?.pending?.kind === "pad") examCheck(msg.chat, msg.lines, exams.get(msg.chat)!)
  else if (msg.type === "check_pad") checkReply(msg.chat, msg.lines)
  if (msg.type === "open") {
    console.error("[fake] open", JSON.stringify(msg))
    if (msg.folder) folders.set(msg.chat, msg.folder)
    else folders.delete(msg.chat)
    const lesson = boundFrom(msg.bound)
    if (lesson) bound.set(msg.chat, lesson)
    else bound.delete(msg.chat)
    if (msg.language) languages.set(msg.chat, msg.language)
    if (msg.exam && !exams.has(msg.chat)) exams.set(msg.chat, resumeExam(msg.chat, msg.exam))
    if (msg.plan) plans.set(msg.chat, msg.plan.concepts.filter((c: any) => !c.dropped).map((c: any) => c.name))
    const provider = msg.provider ?? "claude"
    opened.set(msg.chat, { provider, session: msg.resume ?? `fake-${provider}-${msg.chat}` })
    out({ type: "ready", chat: msg.chat, session: sessionOf(msg.chat), model: "fake" })
  }
  if (msg.type === "send" || msg.type === "check_pad") languages.set(msg.chat, msg.language ?? "")
  if (msg.type === "send" && msg.photo) photoReply(msg.chat, msg.photo.working)
  else if (msg.type === "send") reply(msg.chat, msg.text)
  if (msg.type === "mathly") askMathly(msg)
  if (msg.type === "phone") phones.answer(msg, news => out({ type: "phone", ...news }))
  if (msg.type === "syllabus") syllabus(msg)
  if (msg.type === "title") out({ type: "title", chat: msg.chat, title: process.env.SKYRA_FAKE_TITLE ?? "" })
  if (msg.type === "stop") { const t = running.get(msg.chat); if (t) t.stopped = true }
  if (msg.type === "steer") running.get(msg.chat)?.steers?.push({ id: msg.id, text: msg.text })
}
