# تحدي عقل — Challenge Your Brain

## [▶ افتح اللعبة / Open the game](https://boby355.github.io/challenge-your-brain/)

3D browser game built with Three.js. المرحلة 3: المس العقل أو الطاولة داخل غرفته السماوية. اللعبة أفقية فقط. خطة المراحل في [docs/ROADMAP.md](docs/ROADMAP.md).

## التشغيل من الهاتف
1. في GitHub: Settings ← Pages ← Source: **Deploy from a branch** ← الفرع `main` والمجلد `/ (root)` ← Save.
2. بعد دقيقة أو دقيقتين افتح: https://boby355.github.io/challenge-your-brain/

على الحاسوب: `python3 -m http.server` ثم افتح http://localhost:8000 (لا يعمل بفتح index.html مباشرة).

## الاختبار
- أمسك الهاتف أفقياً. في الوضع العمودي تظهر رسالة التدوير وتتوقف اللعبة.
- المس العقل: يتفاعل وتظهر «تحدّاني» و«إغلاق».
- المس الطاولة: تظهر قائمة الألعاب، وكلها «قريباً».
- زر الرجوع في أندرويد يغلق البطاقة دون مغادرة اللعبة.
- «ملء الشاشة» يظهر فقط في المتصفحات التي تدعمه.
- عند الدخول يرحب بك العقل.
- انتظر نحو 22 ثانية دون لمس: يبدي ملله.
- المس العقل مرة، ثم عدة مرات بسرعة: يتفاجأ ثم ينزعج ثم يغضب.
- اخرج من المتصفح 5 ثوان على الأقل ثم عد.
- لا يمكن تحريك العقل ولا الكاميرا.
- وضع المطور: أضف `?debug` إلى آخر الرابط لمحاكاة أحداث اللعب (لا توجد ألعاب بعد) وتجربة الوجوه. هو مخفي عن اللاعب العادي وليس محمياً.
- اختبار المنطق: `node --test tests/*.test.mjs`

## كيف يعمل
| الملف | وظيفته |
|---|---|
| `src/ExpressionState.js` | أي وجه يظهر: حالة مستمرة `setMood`، ورد فعل مؤقت `react` |
| `src/FaceExpressionManager.js` | تحميل الملصقات والانتقال الناعم |
| `src/room.js` | تحميل الغرفة وتلوينها والسماء والظلال |
| `src/cards.js` | بطاقة العقل وقائمة الألعاب |
| `src/screens.js` | أي بطاقة مفتوحة، وزر الرجوع |
| `src/display.js` | شاشة التدوير وملء الشاشة |
| `src/seatedCamera.js` | كاميرا الجلوس الثابتة |
| `src/behavior/BrainBehavior.js` | أي حدث يؤدي إلى أي وجه وحركة وعبارة، والأولويات والتوقيت |
| `src/behavior/lines.js` | عبارات العقل حسب الحدث |
| `src/brainMotion.js` | حركات الجسم كاملاً (النموذج بلا هيكل عظمي) |
| `src/speechBubble.js` | فقاعة الكلام |
| `src/debug.js` | أدوات وضع المطور |
| `src/faceSurface.js` | السطح المنحني فوق مقدمة الدماغ |
| `assets/stickers/expressions.json` | أسماء الحالات وصورها وأولوياتها |

لإضافة وجه: ضع PNG شفافاً بمقاس 320×340 (منتصف ما بين العينين عند 160,140) في `assets/stickers/faces/` وأضف سطراً في `expressions.json`.

الألعاب ترسل أحداثها لاحقاً: `behavior.emit('player_mistake')`.

## الملفات الأصلية
`assets/models/brain_character.glb` و`assets/stickers/source/face_sheet.png` نسختان غير معدلتين. ملفات `faces/` تُستخرج من اللوحة بالأمر `python3 tools/split_stickers.py`. ملصقا `eyes_closed.png` و`mouth_talk.png` منسوخان من لوحتيك، وإطارات الرمش والكلام تُنتج بالأمر `python3 tools/make_animation_frames.py`.

`assets/models/room.glb` وسكربتا `tools/room/` محفوظة كما وصلت (السكربتان يشيران إلى مسارات `/home/ubuntu`، ولا تحتاجهما اللعبة للتشغيل).

## لم يُنفذ بعد
المحادثة، الذكاء الاصطناعي، الألعاب، ملف APK. ردود الفوز والخسارة والأخطاء جاهزة لكنها لا تعمل إلا بالمحاكاة حتى تُبنى الألعاب.
