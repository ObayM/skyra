import { homedir } from "node:os"
import { join } from "node:path"

export type Policy = "steady" | "struggling" | "fast" | "misconception"

export type Line =
  | string
  | { text: string; side?: string; steer?: string }
  | { pad: string[]; wrong: number }

export type Scenario = {
  id: string
  topic: string
  field: string
  language: "en" | "ar"
  teaching?: "en"
  book?: { folder: string; name: string; field: string; pages: number[] }
  policy: Policy
  misconception?: { idea: string; options: RegExp }
  picture: boolean | null
  lines: Line[]
  mustExplain: string[]
}

export type Teacher = { id: string; provider: "api" | "claude" | "agy" | "codex"; model: string; group: string; effort?: string }

export const teachers: Teacher[] = [
  { id: "deepseek-v4.1-flash", provider: "api", model: "deepseek/deepseek-v4.1-flash", group: "tokenpass" },
  { id: "glm-5.3-flash", provider: "api", model: "zai/glm-5.3-flash", group: "tokenpass" },
  { id: "ergo-1.0", provider: "api", model: "amazon/ergo-1.0", group: "tokenpass" },
  { id: "fable-5.2", provider: "claude", model: "fable", group: "claude" },
  { id: "opus-5.5", provider: "claude", model: "opus", group: "claude" },
  { id: "sonnet-5.5", provider: "claude", model: "sonnet", group: "claude" },
  { id: "haiku-5.5", provider: "claude", model: "haiku", group: "claude" },
  { id: "gemini-4-neon", provider: "agy", model: "gemini-4-neon", group: "agy" },
  { id: "gemini-4-hydrogen", provider: "agy", model: "gemini-4-hydrogen", group: "agy" },
  { id: "gpt-6-luna", provider: "codex", model: "gpt-6-luna", group: "codex" },
]

export const scenarios: Scenario[] = [
  {
    id: "circuits",
    topic: "Why bulbs in series dim when a third bulb is added but parallel bulbs don't",
    field: "physics",
    language: "en",
    policy: "misconception",
    misconception: { idea: "Each bulb uses up some of the current, and the battery always pushes out the same current.", options: /used up|uses up|use up|less (current )?(is )?left|loses? (some )?current|first bulb .*bright|same current no matter|always (gives|pushes) the same current/i },
    picture: true,
    lines: [
      "Why do the bulbs in a series circuit get dimmer when I add a third bulb, but in parallel they stay just as bright? My teacher said it's about resistance but I don't get it.",
      "I think it's because the first bulb uses up some of the current, so there's less left for the next ones.",
      "hmm wait, so the current is the same everywhere in series? then why isn't the last bulb dimmer than the first one?",
      "ok but the battery still pushes out the same current no matter how many bulbs you add, right?",
      "so what's different in parallel then? each bulb gets its own path?",
      { text: "so if I keep adding bulbs in parallel the battery gives out more current? doesn't it run out faster then?", side: "adjacent" },
      "ok so in series with three bulbs it's three times the resistance, so a third of the current?",
      "makes sense now. give me one more to check I really got it",
    ],
    mustExplain: [
      "In series there is one path, so the same current flows through every bulb; current is not used up.",
      "Adding a bulb in series adds resistance, so the total resistance goes up and the current through all bulbs drops (I = V / R_total).",
      "Brightness depends on the power in each bulb; in series the battery's voltage is shared, so each bulb gets less voltage and less power.",
      "In parallel each bulb is connected straight across the battery, so each gets the full battery voltage and keeps its brightness.",
      "Adding a parallel branch doesn't change the other branch currents, but the battery's total current goes up, so it drains faster.",
      "A battery gives a (roughly) fixed voltage, energy per charge, not a fixed current.",
    ],
  },
  {
    id: "kirchhoff-ar",
    topic: "قاعدة كيرشوف الثانية في دائرة فيها بطاريتان (فيزياء الصف الثالث الثانوي المصري)",
    field: "physics",
    language: "ar",
    teaching: "en",
    policy: "steady",
    picture: true,
    lines: [
      "مش فاهم قاعدة كيرشوف التانية لما يكون في الدايرة بطاريتين. إزاي أعرف إشارة القوة الدافعة الكهربية لكل بطارية؟",
      "ممكن تشرحلي بالعربي؟ أنا بذاكر الفيزيا بالعربي",
      "يعني لو البطاريتين عكس بعض بطرحهم من بعض؟",
      "طب لو أنا اخترت اتجاه التيار غلط؟ المسألة كلها هتبوظ؟",
      "استنى، أنا تهت شوية. إيه الفرق بين إن مجموع فروق الجهد في المسار المقفول بصفر وإن مجموع ق.د.ك بيساوي مجموع IR؟",
      "تمام، يعني لو التيار طلع بالسالب ده معناه إيه؟",
      { text: "طب المقاومة الداخلية للبطارية بتتحط فين في المعادلة؟", side: "adjacent" },
      "تمام فهمت، اديني مسألة زي بتاعة الامتحان",
    ],
    mustExplain: [
      "The law: in any closed loop the algebraic sum of the emfs equals the algebraic sum of the IR drops (ΣVB = ΣIR), which comes from conservation of energy.",
      "First choose a direction for the current (and for going round the loop).",
      "Sign of each emf: positive when the chosen direction goes through the battery from its negative to its positive pole, negative otherwise.",
      "Two batteries in the same sense add; opposing ones subtract, and the net emf drives the current.",
      "The battery's internal resistance enters as I·r in the IR sum.",
      "A negative current only means its real direction is opposite to the one assumed; the work is still right.",
    ],
  },
  {
    id: "oxytocin",
    topic: "Why oxytocin is given after delivery and what to watch for (nursing exam guide, postpartum uterotonic drugs)",
    field: "biology and health",
    language: "en",
    book: { folder: join(homedir(), "G12/Nursing - Areas"), name: "Nursing - Areas", field: "biology and health", pages: [34, 35] },
    policy: "steady",
    picture: null,
    lines: [
      "In the postpartum medications part, why is oxytocin given right after delivery, and what exactly do I watch for while the drip is running?",
      "wait, how is that different from methergin? don't they both make the uterus contract?",
      "why does it matter so much if the uterus is soft? what happens with the bleeding?",
      "what's water intoxication? like the mother drank too much water?",
      { text: "is this going to be on the exam?", side: "exam" },
      "ok so if her BP drops or she gets confused during the infusion, what do I do first?",
      "hmm I keep mixing up the before and during checks. can you test me?",
      "ok got it. what's next in this part?",
    ],
    mustExplain: [
      "Oxytocin makes the uterine muscle contract in a pattern like normal physiological contractions.",
      "After delivery a firm, contracted uterus clamps the bleeding vessels at the placental site; a soft (atonic) uterus bleeds, so oxytocin prevents and treats postpartum haemorrhage.",
      "How it is given: a diluted IV infusion (or IM), at a controlled rate.",
      "What to monitor during the infusion: BP and pulse, uterine tone and fundus, bleeding, intake and output, and signs of water intoxication.",
      "Water intoxication comes from oxytocin's antidiuretic effect holding water in (confusion, headache, drowsiness, oedema, little urine), not from drinking too much.",
      "If something is abnormal: stop the infusion, turn her on her left side, check vital signs, inform the doctor.",
      "How methergin differs: a sustained tetanic contraction, and it is avoided in hypertension and pre-eclampsia.",
    ],
  },
  {
    id: "byparts",
    topic: "Integration by parts: how to choose u",
    field: "maths",
    language: "en",
    policy: "steady",
    picture: null,
    lines: [
      "When I integrate by parts, how do I know which part to pick as u? I always pick the wrong one and the integral gets worse.",
      "ok so for ∫x e^x dx I'd pick u = e^x because e^x is easy to differentiate?",
      "hmm wait, I'm lost. why does picking u = x make it easier?",
      { pad: ["u = x, dv = cos(x) dx", "du = dx, v = sin(x)", "∫ x cos(x) dx = x sin(x) + ∫ sin(x) dx", "= x sin(x) - cos(x) + C"], wrong: 3 },
      "oh. so the minus comes from the formula itself, uv minus ∫v du?",
      "what about ∫ln(x) dx? there's only one thing there, so what's u?",
      { text: "and what do I do with ∫e^x sin(x) dx? it just goes on forever", side: "adjacent" },
      "got it, give me one to try on my own",
    ],
    mustExplain: [
      "The formula ∫u dv = uv − ∫v du, and that it comes from the product rule.",
      "The aim when choosing: u should get simpler when differentiated and dv should be easy to integrate, so ∫v du is easier than the start.",
      "A rule of thumb such as LIATE (logs, inverse trig, algebraic, trig, exponential) for which factor to take as u.",
      "For ∫x eˣ dx take u = x, not eˣ, because differentiating x makes it disappear.",
      "The minus sign in uv − ∫v du (the learner's pad slip on line 3).",
      "For ∫ln x dx take u = ln x and dv = dx.",
      "For a cyclic case like ∫eˣ sin x dx, integrate by parts twice and solve for the integral.",
    ],
  },
  {
    id: "redox",
    topic: "Balancing MnO4⁻ + Fe²⁺ → Mn²⁺ + Fe³⁺ in acidic solution",
    field: "chemistry",
    language: "en",
    policy: "struggling",
    picture: null,
    lines: [
      "How do I balance MnO4- + Fe2+ → Mn2+ + Fe3+ in acidic solution? I can never get the charges to work out.",
      "hmm wait, I'm lost. what's an oxidation number again?",
      "so Mn goes from +7 to +2? how did you get +7?",
      "I don't get why we add water. where does the water even come from?",
      "sorry, can you go slower? what's the H+ for?",
      "ok so I multiply the iron one by 5? why 5?",
      "I tried it and got 8 H+ on the left but my charges still don't match",
      "ok I think it's starting to make sense. can I try another one?",
    ],
    mustExplain: [
      "Split it into an oxidation half (Fe²⁺ → Fe³⁺ + e⁻) and a reduction half (MnO₄⁻ → Mn²⁺).",
      "Oxidation numbers: Mn is +7 in MnO₄⁻ (x + 4(−2) = −1) and +2 after, so it gains 5 electrons.",
      "Balance O by adding H₂O, then H by adding H⁺, because the solution is acidic.",
      "Balance charge with electrons: MnO₄⁻ + 8H⁺ + 5e⁻ → Mn²⁺ + 4H₂O.",
      "Multiply so electrons lost equal electrons gained (the iron half × 5).",
      "Add and cancel: MnO₄⁻ + 8H⁺ + 5Fe²⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O, then check atoms and charge (+17 on both sides).",
    ],
  },
  {
    id: "monroe",
    topic: "The Monroe Doctrine's real effect in 1823 compared with later",
    field: "humanities",
    language: "en",
    policy: "steady",
    picture: null,
    lines: [
      "What did the Monroe Doctrine actually do in 1823? My book makes it sound like the US kicked Europe out of Latin America, but they barely had a navy back then.",
      { text: "so who actually kept Europe from taking the colonies back?", steer: "wait sorry, what does 'non-colonization' mean exactly?" },
      { text: "is this going to be on the exam or is it just background?", side: "exam" },
      { text: "random question, but why is it called a doctrine and not a law?", side: "adjacent" },
      "ok so when did it start actually mattering?",
      { text: "what's the Roosevelt Corollary?", steer: "oh and did the Latin American countries actually like it?" },
      { text: "off topic, but do you have a trick for remembering dates? I always mix them up", side: "outside" },
      "ok can you sum up 1823 vs later in like two lines?",
    ],
    mustExplain: [
      "The 1823 context: Latin American wars of independence, fear that Spain and the Holy Alliance would retake the colonies, Russia on the Pacific coast.",
      "What it said: no new European colonization in the Americas, no European interference there, and the US would stay out of Europe's affairs.",
      "Its real effect in 1823 was small: the US couldn't enforce it, and Britain's navy (and Britain's interest in open trade) is what kept other European powers out.",
      "Britain had proposed a joint declaration (Canning); the US chose to issue it alone.",
      "It mattered later: invoked against France in Mexico in the 1860s, the Venezuela crisis of 1895, and the Roosevelt Corollary (1904), which turned it into a reason for US intervention.",
      "Latin American views moved from welcome to resentment as it became a tool of US dominance.",
    ],
  },
  {
    id: "bigo",
    topic: "Big-O of a nested loop whose inner bound depends on i",
    field: "computing",
    language: "en",
    policy: "fast",
    picture: null,
    lines: [
      "What's the Big-O of a nested loop where the inner loop goes from i to n? Like for i in range(n): for j in range(i, n). Is it still n²?",
      "ok so it's n(n+1)/2 steps, which is still O(n²) since constants drop. next?",
      "what if the inner one doubles instead, like j = 1; j < i; j *= 2?",
      "makes sense, about log i each, so n log n overall. what if the inner bound is i*i?",
      "ok got it, next",
      "and if the outer loop halves n each time and the inner loop runs n times?",
      { text: "nice. is there a quick way to spot these without writing out the sum every time?", side: "adjacent" },
      "cool, give me a hard one",
    ],
    mustExplain: [
      "Count the total inner iterations as a sum over i: Σ(n − i) = n(n+1)/2.",
      "Big-O keeps the dominant term and drops constants, so n(n+1)/2 is O(n²): about half the full square, same growth.",
      "When the inner loop doubles (j *= 2) it runs about log i times, so the total Σ log i is O(n log n).",
      "With inner bound i², the total Σ i² ≈ n³/3, so O(n³).",
      "Halving the outer size with an inner loop of n gives n + n/2 + n/4 + … ≈ 2n, so O(n) (a geometric series).",
      "A shortcut: write how many times the inner body runs as a function of i, then sum or bound it.",
    ],
  },
  {
    id: "atp",
    topic: "The ATP yield of glycolysis compared with aerobic respiration",
    field: "biology",
    language: "en",
    policy: "misconception",
    misconception: { idea: "Most of the ATP is made directly by the Krebs cycle.", options: /krebs|citric acid cycle/i },
    picture: true,
    lines: [
      "Why does glycolysis only make 2 ATP when aerobic respiration makes like 30-something? Where does all the extra ATP come from?",
      "I thought most of the ATP came straight from the Krebs cycle?",
      { text: "wait, what's NADH again? I always forget", side: "word" },
      { text: "random, but is that why my legs burn when I sprint?", side: "adjacent" },
      "ok so why do different books say 36 or 38 or 30-32?",
      "hmm, I'm lost on the electron transport chain part. what's actually doing the pumping?",
      "so oxygen just sits at the end catching electrons? that's all it does?",
      "ok got it. can you quiz me on the numbers?",
    ],
    mustExplain: [
      "Glycolysis makes a net 2 ATP (4 made, 2 invested) by substrate-level phosphorylation, plus 2 NADH, in the cytoplasm, without oxygen.",
      "The link reaction and Krebs cycle make only about 2 ATP (as GTP) per glucose directly; their main output is NADH and FADH₂ (and CO₂).",
      "Most ATP comes from oxidative phosphorylation: the electron transport chain uses electrons from NADH and FADH₂ to pump H⁺ across the inner mitochondrial membrane, and ATP synthase makes ATP as H⁺ flows back.",
      "Oxygen is the final electron acceptor (forming water); without it the chain stops.",
      "The tally: about 2.5 ATP per NADH and 1.5 per FADH₂ gives roughly 30–32; older books say 36–38 by using whole-number ratios and ignoring transport costs.",
      "Without oxygen, cells rely on glycolysis plus fermentation (lactate in muscle), only 2 ATP per glucose.",
    ],
  },
  {
    id: "ser-estar",
    topic: "Spanish ser vs estar: why 'está muerto' and not 'es muerto'",
    field: "languages",
    language: "en",
    policy: "misconception",
    misconception: { idea: "Ser is for permanent things and estar is for temporary ones.", options: /permanent|temporar|lasts? forever|doesn'?t change/i },
    picture: false,
    lines: [
      "In Spanish, why is it 'está muerto' and not 'es muerto'? I learned estar is for temporary things, and being dead is pretty permanent.",
      "so 'la fiesta es en mi casa' must be wrong then? a party is temporary",
      "hmm wait, I'm lost. so it's not about temporary vs permanent at all?",
      "what about 'es aburrido' and 'está aburrido'? are both ok?",
      { text: "what do you mean by 'the result of a change', like a state you end up in?", side: "word" },
      "ok so 'soy cansado' is wrong because tired is a state?",
      "but 'Madrid está en España' should be 'es', right? Madrid isn't going anywhere",
      "ok got it, next. can you test me with a few sentences?",
    ],
    mustExplain: [
      "The temporary/permanent rule is a simplification that breaks (está muerto, Madrid está en España, la fiesta es en mi casa).",
      "Ser is for what something is: identity, essential traits, origin, profession, time.",
      "Estar is for states and conditions, especially the result of a change (muerto, cansado, roto).",
      "Estar is for where people and things are; events take ser for where they take place.",
      "Some adjectives change meaning: ser aburrido (boring) vs estar aburrido (bored), ser listo (clever) vs estar listo (ready).",
      "Muerto takes estar because being dead is the state that results from dying.",
    ],
  },
  {
    id: "moles-ar",
    topic: "النسبة المولية من معادلة موزونة: كام مول Fe2O3 من 4 مول Fe3O4 (كيمياء الصف الثالث الثانوي المصري)",
    field: "chemistry",
    language: "ar",
    policy: "struggling",
    picture: true,
    lines: [
      "مش فاهم المسائل اللي بتقول كام مول بيتكون من كام مول. زي 4Fe3O4 + O2 → 6Fe2O3، لو عندي 4 مول Fe3O4 يطلع كام مول Fe2O3؟",
      "مش فاهم، يعني إيه نسبة مولية أصلا؟",
      "طب ليه مش بنقسم على الكتلة؟",
      "استنى تهت. الأرقام اللي قدام المركبات دي بتاعة إيه؟",
      "طب لو عندي 2 مول بس من Fe3O4؟",
      "وازاي أعرف وأنا مش عارف المعادلة أصلا؟",
      "تمام، يعني بقسم وأضرب؟ اديني مسألة تانية",
    ],
    mustExplain: [
      "The coefficients of a balanced equation are mole ratios: 4 mol Fe3O4 react with 1 mol O2 to give 6 mol Fe2O3.",
      "Moles of product = moles given × (its coefficient / the given one's coefficient): 4 × 6/4 = 6 mol Fe2O3.",
      "With 2 mol Fe3O4 the same ratio gives 3 mol Fe2O3.",
      "Mass doesn't go in directly: grams become moles first, through the molar mass.",
      "The ratio needs the balanced equation, so balance it first when it isn't given.",
    ],
  },
  {
    id: "fetal-circulation",
    topic: "How fetal circulation bypasses the lungs and liver: the three shunts (nursing)",
    field: "biology and health",
    language: "en",
    policy: "misconception",
    misconception: { idea: "The fetus still gets some oxygen through its own lungs, just less than after birth.", options: /lungs? (give|gives|add|adds|supply|supplies|oxygenate)|through (its|the) lungs|breath/i },
    picture: true,
    lines: [
      "I have an exam on fetal circulation and I don't get the shunts at all. Why does the baby's blood need to skip the lungs?",
      "I thought the fetus still gets a bit of oxygen from its lungs, just less than after birth?",
      "where exactly is the foramen ovale? between which chambers?",
      "I'm lost. so which blood goes through the ductus arteriosus, and to where?",
      "and the ductus venosus skips the liver? why would it skip the liver?",
      "which vessel in the cord carries the oxygenated blood, the vein or the arteries?",
      "what happens to these shunts after birth?",
      "ok I think I get it. quiz me like the exam",
    ],
    mustExplain: [
      "The placenta, not the lungs, oxygenates fetal blood; the lungs are fluid-filled with high resistance, so most blood bypasses them.",
      "The umbilical vein carries oxygenated blood from the placenta; the two umbilical arteries carry deoxygenated blood back.",
      "Ductus venosus: umbilical vein blood bypasses the liver into the inferior vena cava.",
      "Foramen ovale: an opening between the right and left atria, so blood crosses to the left side without going to the lungs.",
      "Ductus arteriosus: joins the pulmonary artery to the aorta, sending blood past the lungs.",
      "After birth the lungs open, pressures change and the shunts close (fossa ovalis, ligamentum arteriosum, ligamentum venosum).",
    ],
  },
]

export const gateway = "https://ai-gateway.vercel.sh/v1"

export const benchRoot = () => join(process.env.XDG_DATA_HOME || join(homedir(), ".local/share"), "skyra-bench")

export function pick<T extends { id: string }>(all: T[], wanted: string, groups: (item: T) => string[] = () => []) {
  if (wanted === "all") return all
  const names = wanted.split(",")
  const found = all.filter(item => names.includes(item.id) || groups(item).some(g => names.includes(g)))
  if (!found.length) throw new Error(`nothing matches ${wanted}`)
  return found
}
