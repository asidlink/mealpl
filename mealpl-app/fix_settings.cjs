const fs = require('fs');
const path = require('path');
const filePath = path.join(__dirname, 'src', 'pages', 'Settings.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// Replace IonInput for cuisine pref
const old1 = '            <IonInput\n              label="Предпочтения кухни"\n              labelPlacement="stacked"\n              value={cuisinePref}\n              onIonChange={e => { \n                const val = e.detail.value || \'любая\';\n                setCuisinePref(val);\n                cuisinePrefRef.current = val;\n              }}\n              placeholder="итальянская, азиатская, русская..."\n            />';
const new1 = '            <IonTextarea\n              label="Предпочтения кухни"\n              labelPlacement="stacked"\n              value={cuisinePref}\n              onIonChange={e => { \n                const val = e.detail.value || \'любая\';\n                setCuisinePref(val);\n                cuisinePrefRef.current = val;\n              }}\n              placeholder="итальянская, азиатская, русская..."\n              rows={2}\n              autoGrow={true}\n            />';
content = content.replace(old1, new1);

// Replace IonInput for dietary restrictions
const old2 = '            <IonInput\n              label="Диетические ограничения"\n              labelPlacement="stacked"\n              value={dietaryRestrictions}\n              onIonChange={e => { \n                const val = e.detail.value || \'\';\n                setDietaryRestrictions(val);\n                dietaryRestrictionsRef.current = val;\n              }}\n              placeholder="без глютена, вегетарианское, без острого..."\n            />';
const new2 = '            <IonTextarea\n              label="Диетические ограничения"\n              labelPlacement="stacked"\n              value={dietaryRestrictions}\n              onIonChange={e => { \n                const val = e.detail.value || \'\';\n                setDietaryRestrictions(val);\n                dietaryRestrictionsRef.current = val;\n              }}\n              placeholder="без глютена, вегетарианское, без острого..."\n              rows={2}\n              autoGrow={true}\n            />';
content = content.replace(old2, new2);

fs.writeFileSync(filePath, content, 'utf8');
console.log('Settings.tsx updated successfully');
