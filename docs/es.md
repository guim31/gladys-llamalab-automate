# LlamaLab Automate

Ejecute flujos de [Automate](https://llamalab.com/automate/) en su teléfono
Android desde Gladys: una escena envía un mensaje (texto o JSON) por el
servicio oficial de mensajes en la nube de LlamaLab, y un flujo que empieza con
un bloque **Cloud message receive** reacciona (mostrar una notificación,
encender la linterna, abrir una aplicación, decir algo…). Gladys también puede
enviarle sus propios mensajes por esta vía.

> **Desarrollada sin el hardware: sus comentarios son bienvenidos.** Esta
> integración se ha probado contra el punto de acceso real de LlamaLab (campos
> que faltan, secreto rechazado), pero sin el secreto de una cuenta real, sin
> teléfono Android con Automate y sin una instalación real de Gladys: el envío
> correcto se ha probado contra un punto de acceso simulado, construido según
> la documentación de LlamaLab. Si algo no funciona como se describe, dígalo en
> el [foro de Gladys](https://community.gladysassistant.com) o en las
> [issues](https://github.com/guim31/gladys-llamalab-automate/issues).

## Lo que necesita

- Gladys Assistant 5.1.0 o posterior, con acceso a Internet.
- La aplicación **Automate** (LlamaLab) en cada teléfono o tableta Android que
  recibe los mensajes, desde Google Play, con los servicios de Google Play en
  funcionamiento.
- La **cuenta de Google** que Automate usa en esos teléfonos.
- Un **secreto**: en
  [llamalab.com/automate/cloud](https://llamalab.com/automate/cloud/), haga
  clic en el botón junto a **Secret**, inicie sesión con una cuenta de Google
  y copie el secreto mostrado. Generar uno nuevo revoca el anterior; también
  puede revocarlo en los ajustes de seguridad de su cuenta de Google.

## Configuración

Instale la integración desde **Integraciones → Instalar desde GitHub** con la
dirección `https://github.com/guim31/gladys-llamalab-automate` y rellene su
configuración:

| Campo                             | Qué introducir                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Secreto                           | El secreto generado en llamalab.com. Nunca se escribe en los registros.                              |
| Cuenta de Google de los teléfonos | La cuenta que Automate usa en los teléfonos, p. ej. `direccion@gmail.com`.                           |
| Dispositivos (opcional)           | Nombres cortos para sus dispositivos: `Cocina = Google Pixel 8; Tableta = samsung SM-X200`.          |
| Prioridad predeterminada          | Normal o Alta: Alta despierta el teléfono, úsela con moderación (batería, y Google puede limitarla). |
| Límite diario                     | El máximo de mensajes en 24 horas (100 por defecto): protege el teléfono de una escena en bucle.     |
| Idioma                            | Idioma del mensaje de prueba, de los errores pasados a los disparadores y de la nota sobre imágenes. |

El dispositivo es lo que Automate llama la «marca» del dispositivo: el
fabricante y luego el modelo, distinguiendo mayúsculas (por ejemplo
`Google Pixel 8`). En caso de duda, envíe un mensaje desde ese teléfono con un
bloque **Cloud message send**: la salida **From device** del bloque que lo
recibe lo muestra. Sin dispositivo, un mensaje va a todos los dispositivos de
la cuenta.

### El flujo de recepción

En Automate, cree un flujo, inícielo y déjelo en marcha:

```
Flow beginning
     │
     ▼
Cloud message receive          To Google account: su cuenta
     │                         Payload → variable: payload
     ▼
Notification show              Title: «Gladys»   Message: payload
     │
     └──────────► vuelta a «Cloud message receive»
```

1. Añada un bloque **Cloud message receive**, elija la cuenta de Google y en
   **Payload** escriba un nombre de variable, `payload`.
2. Conéctelo con lo que debe hacer el mensaje: **Notification show** con
   `payload` como mensaje, o un bloque **Expression true?** que compruebe
   `payload = "abrir_garaje"` para elegir entre varias acciones. Un mensaje
   JSON llega como diccionario: `payload["action"]`.
3. Conecte el final de nuevo a **Cloud message receive**, para que el flujo
   espere el siguiente mensaje.

Pulse después **Enviar un mensaje de prueba** en la configuración de la
integración: el flujo recibe `Mensaje de prueba de Gladys` (en el idioma de la
integración).

## Lo que envía Gladys

- **Sus mensajes de Gladys** (los mensajes de sus escenas, las respuestas de
  Gladys, sus mensajes del sistema): solo si activa **Enviar mis mensajes de
  Gladys a Automate** en su perfil de Gladys, en el bloque Automate de «Mi
  cuenta». Allí puede indicar otra cuenta de Google, un dispositivo de la lista
  y una prioridad. El mensaje llega como texto; por encima de 2 KB se corta con
  «…», y una imagen de cámara se sustituye por una nota breve (2 KB no pueden
  contenerla).
- **Los mensajes de la acción de escena**, en texto o JSON.
- **El mensaje de prueba** de la configuración y del panel.

## Panel

El widget **LlamaLab Automate** indica si la integración está lista (o qué
ajuste falta, o si Automate ha rechazado el secreto), los mensajes enviados en
las últimas 24 horas frente al límite diario, la hora del último, el último
fallo y un botón **Enviar una prueba**. La línea de fallo y el botón pueden
ocultarse por separado en los ajustes del widget.

## Escenas

### Disparadores

- **Mensaje de Automate no enviado**: no se ha podido enviar un mensaje de una
  escena o de Gladys. Filtros: el motivo (configuración incompleta, secreto
  rechazado, mensaje rechazado, límite diario alcanzado, demasiados mensajes
  para Automate, llamalab.com inaccesible, sin respuesta clara) y quién lo
  envió. Variables: `reason`, `origin`, `error`. Como máximo una vez por motivo
  cada 15 minutos, para que una escena que responda no entre en bucle.
- **Límite diario de Automate alcanzado**: los mensajes de las últimas 24 horas
  han alcanzado el límite de la configuración. Una vez, hasta que el número
  baje. Un mensaje rechazado en el límite también activa **Mensaje de Automate no enviado** (motivo: límite diario alcanzado). Variable: `limit`.

### Acciones

**Enviar un mensaje de Automate**: el mensaje (2 KB como máximo, se admiten
variables de la escena), su formato (texto por defecto, o JSON), el dispositivo
(un nombre de la lista, o vacío para todos los dispositivos) y la prioridad
(vacía: la de la configuración). Un fallo termina con un mensaje en rojo que
indica el motivo.

### Ideas de escenas

- Al atardecer, enviar `luces` a la tableta del salón: su flujo enciende la
  pantalla y abre el panel.
- Cuando salta la alarma, enviar `{"action":"alarma","sala":"garaje"}` en JSON
  con la prioridad Alta: el flujo reproduce un sonido y muestra la sala.
- Con **Mensaje de Automate no enviado**, enviarse un mensaje de Gladys por
  otro canal (Telegram, correo).

## Solución de problemas

- **«Secreto rechazado por Automate»**: el secreto se ha revocado (se generó
  uno nuevo, o se retiró el acceso en la cuenta de Google). Genere uno en
  llamalab.com y péguelo en la configuración.
- **Enviado, pero no pasa nada en el teléfono**: el flujo debe estar en marcha,
  con su bloque **Cloud message receive** en la cuenta de Google correcta; el
  dispositivo del mensaje debe escribirse exactamente como lo muestra Automate
  (mayúsculas incluidas). Pruebe sin dispositivo. El ahorro de batería puede
  retrasar un mensaje de prioridad Normal.
- **«Sin respuesta clara de Automate»**: la solicitud salió pero no volvió
  ninguna respuesta. Puede que el mensaje haya llegado: no se reenvía, para que
  un flujo nunca se ejecute dos veces por error.
- **«Límite diario de la configuración alcanzado»**: suba el límite o busque la
  escena que envía con demasiada frecuencia.

## Límites

- Los mensajes pasan por los servidores de LlamaLab y de Google: hace falta
  Internet en ambos lados, y **no están cifrados de extremo a extremo** (aviso
  de la propia LlamaLab). No envíe secretos en ellos.
- 2 KB como máximo por mensaje. LlamaLab no publica otro límite; Google puede
  limitar los mensajes de prioridad Alta. Automate puede entregar un mensaje
  dos veces.
- Solo envío: un flujo no puede responder a Gladys a través de esta integración.
- Sin afiliación con LlamaLab. Automate es una marca de LlamaLab.
