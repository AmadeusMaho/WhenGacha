# Copias de eventos desde el PC (tarea programada "WhenGacha snapshots")

Algunas fuentes bloquean la IP del servidor de Botkeep (centro de datos), pero aceptan una IP doméstica:

- **BrownDust2** (`webapi.browndust2.com`): responde `403` al servidor.
- **Game8** (CZN y NTE): responde `202`, un desafío anti-bots de AWS WAF (CloudFront). No se intenta resolver.

La solución es generar las copias de todos los juegos **desde el PC** y publicarlas en la rama `data` del repositorio. El servidor revisa esa rama cada 20 minutos
y adopta las copias más recientes que las suyas (si tienen menos de 48 h). No hace falta redesplegar.

El script es `scripts/run-snapshot.ps1` (ejecuta `node scripts/snapshot.mjs --publish`). Lee el token y los canales de Discord de `.env.local`, que **nunca se sube**
al repositorio; sin ellos, las copias saldrían sin los anuncios de Discord.

Todos los comandos son para **PowerShell** y se ejecutan en el PC.

## Tras formatear (o en un PC nuevo): `Instalar recolector.bat`

**Antes de formatear, guarda fuera del PC `app\.env.local`** (token y canales de Discord: no está en el repositorio y no se puede recuperar de él).

1. Instala Node.js y Git: `winget install OpenJS.NodeJS.LTS` y `winget install Git.Git`.
2. Clona el repositorio (`git clone https://github.com/AmadeusMaho/WhenGacha app`) y copia tu `.env.local` dentro de `app\`.
3. Doble clic en **`Instalar recolector.bat`** (raíz del repositorio). Comprueba Node, Git, `.env.local` y el acceso a GitHub (si hace falta,
   abre el inicio de sesión), instala las dependencias y registra la tarea con `scripts\install-task.ps1`: cada 3 h, en una ventana minimizada con barra de progreso, y recupera las
   ejecuciones perdidas con el PC apagado. Lanza la primera en el momento. Se puede volver a ejecutar sin problema (sustituye la tarea).

Lo de abajo es lo mismo paso a paso, a mano.

## Crear la tarea (cada 3 horas)

```powershell
schtasks /Create /TN "WhenGacha snapshots" /SC HOURLY /MO 3 /TR "powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\PC\Documents\Whengacha\app\scripts\run-snapshot.ps1"
```

## Ventana minimizada con barra de progreso (1 dic 2026)

La tarea abre PowerShell **minimizado** (en la barra de tareas, sin quitar el foco): al abrirlo se ve cada paso (juego a juego, en verde lo
actualizado, en amarillo lo que conserva la copia anterior, en rojo los errores), una barra de progreso con el juego en curso y el tiempo
restante estimado, y un resumen al final. Se cierra sola 20 s después (2 min si falló). El log `.cache\snapshot.log` guarda lo mismo sin la barra.
La barra la emite `scripts/snapshot.mjs` solo con `SNAPSHOT_PROGRESS=1` (lo pone `run-snapshot.ps1`; en GitHub Actions no sale).
Para probar sin publicar: `powershell -ExecutionPolicy Bypass -File app\scripts\run-snapshot.ps1 -NoPublish`.

```powershell
$a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -WindowStyle Minimized -ExecutionPolicy Bypass -File "C:\Users\PC\Documents\Whengacha\app\scripts\run-snapshot.ps1"'; Set-ScheduledTask -TaskName 'WhenGacha snapshots' -Action $a
```

Para volver a ocultarla del todo, lo mismo con `-WindowStyle Hidden` (puede verse un destello de una fracción de segundo al arrancar).

## Que recupere las ejecuciones perdidas al encender el PC

Si el PC está apagado a la hora programada, la ejecución se pierde. Con esto se ejecuta en cuanto se encienda:

```powershell
$s = (Get-ScheduledTask -TaskName 'WhenGacha snapshots').Settings; $s.StartWhenAvailable = $true; Set-ScheduledTask -TaskName 'WhenGacha snapshots' -Settings $s
```

## Ejecutarla ahora mismo

```powershell
Start-ScheduledTask -TaskName 'WhenGacha snapshots'
```

## Ver su estado (última y próxima ejecución)

```powershell
Get-ScheduledTask -TaskName 'WhenGacha snapshots' | Get-ScheduledTaskInfo | Select-Object LastRunTime, LastTaskResult, NextRunTime
```

`LastTaskResult` = `0` significa que terminó bien; `267011` = todavía no se ha ejecutado nunca.

## Ver qué hizo (últimas líneas del log)

```powershell
Get-Content "C:\Users\PC\Documents\Whengacha\app\.cache\snapshot.log" -Tail 30 -Encoding utf8
```

Cada ejecución lista los juegos con su número de elementos y termina con `publicadas en la rama data`.

## Borrar la tarea

```powershell
Unregister-ScheduledTask -TaskName 'WhenGacha snapshots' -Confirm:$false
```

## Discord: lista de canales

`DISCORD_CHANNELS` debe ser la misma en `.env.local`, en Botkeep y en el secreto de GitHub Actions (el token, `DISCORD_TOKEN`, no se escribe aquí):

```
stellasora:1568334305728659496,bluearchive:1568333566566207658,limbus:1568338884558061578,arknights:1568339330332885184,honkai3:1568351612697575424,azurlane:1568350070858977340,infinitynikki:1568519866464600217,nikke:1569427788492972082,dna:1570290121004294244
```

Al añadir un juego por Discord, se suma `<id del juego>:<id del canal>` al final en los tres sitios. Botkeep solo lee las variables al arrancar (hace falta redesplegar).

## Alternativas al PC

- **Android con Termux**: instalar Node y Git, clonar el repositorio, crear `.env.local` y programar `node scripts/snapshot.mjs --publish` cada pocas horas.
  La IP de datos móviles es de operador y debería pasar los filtros. Hay que excluir Termux de la optimización de batería y guardar en el teléfono un token
  de GitHub para publicar. En iPhone no es práctico (no permite tareas programadas de este tipo).
- **Un dispositivo siempre encendido en casa** (p. ej. una Raspberry Pi): lo mismo que la tarea del PC, sin depender de que el PC esté encendido.
