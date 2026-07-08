$f = "c:\TEST\mealpl\mealpl-app\src\pages\Settings.tsx"
$c = Get-Content $f -Raw

# Replace first IonInput (cuisine) with IonTextarea
$cuisineOld = '<IonInput
              label="Предпочтения кухни"
              labelPlacement="stacked"
              value={cuisinePref}
              onIonChange={e => { 
                const val = e.detail.value || ''любая'';
                setCuisinePref(val);
                cuisinePrefRef.current = val;
              }}
              placeholder="итальянская, азиатская, русская..."
            />'

$cuisineNew = '<IonTextarea
              label="Предпочтения кухни"
              labelPlacement="stacked"
              value={cuisinePref}
              onIonChange={e => { 
                const val = e.detail.value || ''любая'';
                setCuisinePref(val);
                cuisinePrefRef.current = val;
              }}
              placeholder="итальянская, азиатская, русская..."
              rows={2}
              autoGrow={true}
            />'

$c = $c.Replace($cuisineOld, $cuisineNew)

Set-Content $f $c
Write-Host "Done"
