# تحدي عقل — Challenge Your Brain

## [▶ افتح اللعبة / Open the game](https://boby355.github.io/challenge-your-brain/)

3D browser game built with Three.js. المرحلة 1: الغرفة السماوية الدائمة، والعقل واقف في الطرف المقابل من الطاولة. خطة المراحل في [docs/ROADMAP.md](docs/ROADMAP.md).

## التشغيل من الهاتف
1. في GitHub: Settings ← Pages ← Source: **Deploy from a branch** ← الفرع `main` والمجلد `/ (root)` ← Save.
2. بعد دقيقة أو دقيقتين افتح: https://boby355.github.io/challenge-your-brain/

على الحاسوب: `python3 -m http.server` ثم افتح http://localhost:8000 (لا يعمل بفتح index.html مباشرة).

## الاختبار
- اسحب على الغرفة لتنظر حولك وأنت جالس، واسحب بإصبعين للتقريب، واضغط «توسيط النظر» للعودة.
- اسحب على العقل ليدور، ثم اتركه ليعود نحوك.
- افتح «تعابير العقل» لتجربة الوجوه الخمسة عشر والكلام والرمش والإضاءة والحركة.
- اختبار المنطق: `node --test tests/*.test.mjs`

## كيف يعمل
| الملف | وظيفته |
|---|---|
| `src/ExpressionState.js` | أي وجه يظهر: حالة مستمرة `setMood`، ورد فعل مؤقت `react` |
| `src/FaceExpressionManager.js` | تحميل الملصقات والانتقال الناعم |
| `src/room.js` | تحميل الغرفة وتلوينها والسماء والظلال |
| `src/seatedView.js` | كاميرا الجلوس واللمس |
| `src/faceSurface.js` | السطح المنحني فوق مقدمة الدماغ |
| `assets/stickers/expressions.json` | أسماء الحالات وصورها وأولوياتها |

لإضافة وجه: ضع PNG شفافاً بمقاس 320×340 (منتصف ما بين العينين عند 160,140) في `assets/stickers/faces/` وأضف سطراً في `expressions.json`.

لربط الذكاء الاصطناعي لاحقاً: `face.setMood('SMUG')` أو `face.react('SHOCKED')`، وأثناء ظهور النص `face.talk(ms)`.

## الملفات الأصلية
`assets/models/brain_character.glb` و`assets/stickers/source/face_sheet.png` نسختان غير معدلتين. ملفات `faces/` تُستخرج من اللوحة بالأمر `python3 tools/split_stickers.py`. ملصقا `eyes_closed.png` و`mouth_talk.png` منسوخان من لوحتيك، وإطارات الرمش والكلام تُنتج بالأمر `python3 tools/make_animation_frames.py`.

`assets/models/room.glb` وسكربتا `tools/room/` محفوظة كما وصلت (السكربتان يشيران إلى مسارات `/home/ubuntu`، ولا تحتاجهما اللعبة للتشغيل).

## لم يُنفذ بعد
لمس العقل والطاولة، المحادثة، الذكاء الاصطناعي، الألعاب، ملف APK.
