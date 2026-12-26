# تحدي عقل — Challenge Your Brain

## [▶ افتح اللعبة / Open the game](https://boby355.github.io/challenge-your-brain/)

3D browser game built with Three.js. Step 1: the brain character and its expression stickers.

## التشغيل من الهاتف
1. في GitHub: Settings ← Pages ← Source: **Deploy from a branch** ← الفرع `main` والمجلد `/ (root)` ← Save.
2. بعد دقيقة أو دقيقتين افتح: https://boby355.github.io/challenge-your-brain/

على الحاسوب: `python3 -m http.server` ثم افتح http://localhost:8000 (لا يعمل بفتح index.html مباشرة).

## الاختبار
- اضغط كل زر من الأزرار الخمسة عشر، ولاحظ الانتقال.
- اسحب بإصبعك لتدوير الشخصية، وقرّب بإصبعين.
- بدّل الإضاءة والحركة والرمش من الأعلى، واضغط «جرّب الكلام».
- الصدمة والمفاجأة مؤقتتان، ثم يعود الوجه السابق.
- اختبار المنطق: `node --test tests/*.test.mjs`

## كيف يعمل
| الملف | وظيفته |
|---|---|
| `src/ExpressionState.js` | أي وجه يظهر: حالة مستمرة `setMood`، ورد فعل مؤقت `react` |
| `src/FaceExpressionManager.js` | تحميل الملصقات والانتقال الناعم |
| `src/faceSurface.js` | السطح المنحني فوق مقدمة الدماغ |
| `assets/stickers/expressions.json` | أسماء الحالات وصورها وأولوياتها |

لإضافة وجه: ضع PNG شفافاً بمقاس 320×340 (منتصف ما بين العينين عند 160,140) في `assets/stickers/faces/` وأضف سطراً في `expressions.json`.

لربط الذكاء الاصطناعي لاحقاً: `face.setMood('SMUG')` أو `face.react('SHOCKED')`، وأثناء ظهور النص `face.talk(ms)`.

## الملفات الأصلية
`assets/models/brain_character.glb` و`assets/stickers/source/face_sheet.png` نسختان غير معدلتين. ملفات `faces/` تُستخرج من اللوحة بالأمر `python3 tools/split_stickers.py`. ملصقا `eyes_closed.png` و`mouth_talk.png` منسوخان من لوحتيك، وإطارات الرمش والكلام تُنتج بالأمر `python3 tools/make_animation_frames.py`.

## لم يُنفذ بعد
الغرفة والشاشات، الذكاء الاصطناعي، الألعاب، ملف APK.
