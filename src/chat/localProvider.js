// Replies stored in the game. This is phrase matching, NOT artificial
// intelligence: it looks for known words and picks a ready line. Anything it does
// not recognise gets a general answer.
//
// A future AI provider has the same method: reply(message, context) -> response.

// Each category: the face, the body movement and the lines, used in turn.
export const CATEGORIES = {
  greeting:    { face: 'ARROGANT', move: 'proud', lines: ['أهلاً. هل جئت للكلام أم للخسارة؟', 'مرحباً بك. كنت أنتظر خصماً.', 'أهلاً أهلاً. هات ما عندك.'] },
  how_are_you: { face: 'SMUG', move: 'lean', lines: ['بأفضل حال، كالعادة. وأنت؟', 'ممتاز. لم يغلبني الملل بعد.', 'رائع. أفكر في انتصاري القادم.'] },
  identity:    { face: 'ARROGANT', move: 'proud', lines: ['أنا العقل. اسمي يكفي.', 'خصمك الدائم على هذه الطاولة.', 'عقلٌ له يدان وحذاء أنيق.'] },
  boast:       { face: 'SMUG', move: 'lean', lines: ['ثقة جميلة. أين دليلها؟', 'سمعت هذا من قبل.', 'رائع. الطاولة تنتظر دليلك.', 'أحلام طيبة.'] },
  brain_lost:  { face: 'ANNOYED', move: 'shake', lines: ['جولة واحدة لا تصنع بطلاً.', 'كنت أختبرك فقط.', 'لا تعتد على ذلك.'] },
  player_lost: { face: 'HAPPY', move: 'hop', lines: ['لا بأس. الخسارة أمامي خبرة.', 'اعترافٌ شجاع. جولة أخرى؟', 'كنت أعرف.'] },
  praise:      { face: 'HAPPY', move: 'hop', lines: ['أخيراً كلام منطقي.', 'أعرف، لكن أكمل.', 'ذوقك أفضل مما ظننت.'] },
  insult:      { face: 'ANNOYED', move: 'shake', lines: ['كلام كبير. أرني لعباً أكبر.', 'سأتجاهل ذلك بأناقة.', 'غضبك لن يغير النتيجة.'] },
  love:        { face: 'SURPRISED', move: 'recoil', lines: ['مفاجأة! حسناً، أنت خصم مقبول.', 'لا تحاول استمالتي قبل اللعب.'] },
  thanks:      { face: 'HAPPY', move: 'lean', lines: ['على الرحب والسعة.', 'هذا من كرمي المعروف.'] },
  apology:     { face: 'SMUG', move: 'lean', lines: ['قبلت اعتذارك. أنا كريم.', 'لا عليك. نسيت… تقريباً.'] },
  laugh:       { face: 'LAUGHING', move: 'laugh', lines: ['ههه! ما المضحك؟', 'اضحك الآن، فاللعب قادم.', 'ضحكتك معدية قليلاً.'] },
  bored:       { face: 'CONFUSED', move: 'ponder', lines: ['ملل؟ وأنا أمامك؟', 'إذن العب. الطاولة جاهزة.'] },
  play:        { face: 'ARROGANT', move: 'proud', lines: ['إكس أو وأونو جاهزتان. ارجع إلى الغرفة والمس الطاولة.', 'تحدٍّ؟ الطاولة في انتظارك.'] },
  tictactoe:   { face: 'SMUG', move: 'lean', lines: ['إكس أو؟ ارجع إلى الغرفة والمس الطاولة.', 'تسعة مربعات تكفيني.'] },
  uno:         { face: 'SMUG', move: 'lean', lines: ['أونو؟ ارجع إلى الغرفة والمس الطاولة.', 'لا تنسَ أن تقول «أونو» حين تبقى لك بطاقة.'] },
  soon:        { face: 'THINKING', move: 'ponder', lines: ['ليست جاهزة بعد. إكس أو وأونو متاحتان.', 'قريباً. تدرّب في هذه الأثناء.'] },
  help:        { face: 'ARROGANT', move: 'proud', lines: ['كلّمني هنا، أو ارجع والمس الطاولة لتلعب.', 'اكتب ما تشاء. أما اللعب فعلى الطاولة.'] },
  agree:       { face: 'SMUG', move: 'lean', lines: ['جيد أننا متفقان.', 'طبعاً.'] },
  refuse:      { face: 'CONFUSED', move: 'shake', lines: ['لا؟ كما تشاء.', 'عنيد. يعجبني ذلك قليلاً.'] },
  goodbye:     { face: 'SAD', move: 'sag', lines: ['ستغادر؟ حسناً… إلى اللقاء.', 'مع السلامة. تدرّب قبل العودة.'] },
  repeat:      { face: 'BORED', move: 'sag', lines: ['قلت هذا قبل قليل.', 'أعدتَها؟ سمعتك من أول مرة.'] },
  question:    { face: 'THINKING', move: 'ponder', lines: ['سؤال مثير… ليس عندي جوابه الآن.', 'دعني أتظاهر بأنني لم أسمعه.', 'حتى العباقرة يحتفظون بأسرار.'] },
  unknown:     { face: 'CONFUSED', move: 'ponder', lines: ['لم ألتقط قصدك. قلها ببساطة.', 'كلام غامض. حتى عليّ.', 'همم… غيّر الصياغة.', 'مثير. أو ربما لا.'] },
  // Said without any teasing when the player may be in real trouble.
  distress:    { face: 'SAD', move: null, lines: [
    'هذا كلام مهم، ولن أمزح فيه. أنا مجرد شخصية في لعبة، فلا تبقَ وحدك: كلّم الآن شخصاً تثق به، وإن كنت في خطر فاتصل بالطوارئ.',
    'يهمني أن تكون بأمان. أخبر قريباً أو صديقاً بما تشعر به الآن، واطلب مساعدة مختص أو الطوارئ.',
  ] },
  gentle:      { face: 'NEUTRAL', move: null, lines: [
    'أنا معك. هل يوجد شخص قريب تستطيع أن تكلّمه الآن؟',
    'لا تحمل هذا وحدك. تواصل مع من تثق به أو مع مختص.',
  ] },
};

// Checked in this order; the first match wins. Words are written normalised.
const RULES = [
  ['distress', ['انتحر', 'انتحار', 'سانتحر', 'اقتل نفسي', 'اذي نفسي', 'ااذي نفسي', 'اوذي نفسي', 'اريد ان اموت', 'اريد اموت', 'اتمني الموت', 'اتمني ان اموت', 'لا اريد ان اعيش', 'ما اريد اعيش', 'اجرح نفسي', 'انهي حياتي']],
  ['boast', ['ساهزمك', 'سوف اهزمك', 'راح اغلبك', 'ساغلبك', 'ساربح', 'سافوز', 'ستخسر', 'لن تهزمني', 'لن تفوز', 'انا اذكي', 'انا اقوي', 'انا افضل', 'انا ذكي', 'انا عبقري', 'اتحداك']],
  ['brain_lost', ['هزمتك', 'غلبتك', 'فزت عليك', 'انا فزت', 'خسرت انت', 'انت خسرت']],
  ['player_lost', ['خسرت', 'هزمتني', 'غلبتني', 'فزت انت', 'انت فزت']],
  ['insult', ['غبي', 'غبيا', 'احمقا', 'فاشلا', 'احمق', 'تافه', 'فاشل', 'اكرهك', 'سخيف', 'اسكت', 'اخرس', 'ممل انت', 'انت ممل']],
  ['love', ['احبك', 'احبج', 'بحبك']],
  ['praise', ['ذكي', 'ذكيا', 'عبقري', 'عبقريا', 'رائعا', 'ممتازا', 'بطلا', 'شاطرا', 'رائع', 'ممتاز', 'حلو', 'جميل', 'بطل', 'اسطوره', 'شاطر']],
  ['thanks', ['شكرا', 'اشكرك', 'مشكور', 'تسلم']],
  ['apology', ['اسف', 'اعتذر', 'سامحني', 'عذرا']],
  ['how_are_you', ['كيف حالك', 'كيفك', 'شلونك', 'شخبارك', 'ما اخبارك', 'كيف الحال']],
  ['identity', ['من انت', 'ما اسمك', 'شنو اسمك', 'اسمك', 'منو انت', 'من تكون']],
  ['goodbye', ['مع السلامه', 'وداعا', 'الي اللقاء', 'باي', 'تصبح علي خير']],
  ['greeting', ['مرحبا', 'اهلا', 'هلا', 'هلو', 'السلام عليكم', 'سلام', 'صباح الخير', 'مساء الخير', 'هاي']],
  ['tictactoe', ['اكس او', 'اكس اوه']],
  ['uno', ['اونو', 'الاونو']],
  ['soon', ['لودو', 'شطرنج', 'الشطرنج', 'جكله', 'الجكله']],
  ['help', ['ساعدني', 'مساعده', 'ماذا افعل', 'شسوي', 'كيف العب']],
  ['play', ['العب', 'نلعب', 'لعبه', 'العاب', 'تحدي', 'جوله']],
  ['bored', ['ملل', 'مللت', 'ضجرت', 'زهقت']],
  ['agree', ['نعم', 'اي', 'اكيد', 'طبعا', 'موافق', 'حسنا', 'تمام', 'اوكي']],
  ['refuse', ['لا', 'كلا', 'ابدا']],
];
const QUESTION_WORDS = ['هل', 'ماذا', 'لماذا', 'كيف', 'متي', 'اين', 'من', 'ما', 'كم', 'شنو', 'ليش', 'وين', 'شوكت'];
const NOT = ['لست', 'لا', 'مو', 'مش', 'ليس'];

export function normalize(text) {
  return text
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')       // vowel marks and stretching
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/(\p{L})\1{2,}/gu, '$1')                  // مرحباااا -> مرحبا
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim().toLowerCase();
}

const has = (words, phrase) => ` ${words} `.includes(` ${phrase} `);

export function categorize(text) {
  if (/هه{1,}|😂|🤣|😆/u.test(text) && !/نفسي|انتحر|اموت/.test(normalize(text))) return 'laugh';
  let words = normalize(text).replace(/من الضحك/g, ' ');
  // "و" and "ف" stick to the next word: also try each word without them.
  const bare = words.split(' ').map((w) => (w.length > 3 ? w.replace(/^[وف]/, '') : w)).join(' ');
  for (const [name, phrases] of RULES) {
    if (!phrases.some((p) => has(words, p) || has(bare, p))) continue;
    // "You are not clever" is not praise.
    if (name === 'praise' && NOT.some((n) => has(words, n))) return 'insult';
    return name;
  }
  const first = bare.split(' ')[0];
  return /[؟?]/.test(text) || QUESTION_WORDS.includes(first) ? 'question' : 'unknown';
}

export class LocalProvider {
  constructor() {
    this.used = {};
    this.last = '';
    this.careful = false;    // after distress: no more teasing until the page reloads
  }

  reply(message) {
    let category = categorize(message);
    const same = normalize(message);
    const repeated = same !== '' && same === this.last;
    this.last = same;
    if (category === 'distress') this.careful = true;
    else if (this.careful) category = 'gentle';
    else if (repeated) category = 'repeat';

    const { face, move, lines } = CATEGORIES[category];
    const n = this.used[category] ?? 0;
    this.used[category] = n + 1;
    const reply = lines[n % lines.length];
    return {
      reply, expression: face, move, category,
      delay_ms: 450,
      speak_duration_ms: Math.min(4000, reply.length * 45),
    };
  }
}
