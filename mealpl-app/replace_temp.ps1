$f=" "\c:\TEST\mealpl\mealpl-app\src\pages\Settings.tsx\'  
$c=[System.IO.File]::ReadAllText($f)  
$c=$c.Replace(\IonInput\',\IonInputXXX\')  
[System.IO.File]::WriteAllText($f,$c)  
