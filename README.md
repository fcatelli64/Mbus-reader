# mbus-reader

Legge un contabilizzatore di calore **Engelmann SensoStar 2** (o qualsiasi altro
contatore M-Bus cablato) tramite un adattatore USB/M-Bus collegato a un
Raspberry Pi e pubblica i valori su **Home Assistant** via MQTT, con creazione
automatica delle entità (MQTT discovery).

```
SensoStar 2 ──M-Bus (2 fili)── adattatore USB/M-Bus ──USB── Raspberry Pi ──Wi-Fi/MQTT── Home Assistant
```

Le entità non sono cablate nel codice: il programma decodifica tutto ciò che il
contatore trasmette (energia, volume, potenza, portata, temperature di mandata e
ritorno, ΔT, valori storici, ingressi impulsi, data/ora, errori…) e crea
un'entità per ogni valore.

## 1. Hardware

- **Cavo M-Bus**: i due fili del cavo M-Bus che esce dal contatore vanno ai due
  morsetti M-Bus dell'adattatore. La polarità è indifferente. Gli altri fili
  del contatore (i 2 ingressi impulsi) non vanno collegati all'adattatore.
- **Raspberry Pi 3**: installa *Raspberry Pi OS Lite (64-bit)* con Raspberry Pi
  Imager, impostando già lì Wi-Fi (solo 2,4 GHz), utente e SSH.
- L'adattatore compare come `/dev/ttyUSB0`. Il percorso stabile si trova con
  `ls -l /dev/serial/by-id/`.

## 2. Home Assistant

1. Installa l'add-on **Mosquitto broker** e l'integrazione **MQTT**.
2. Crea un utente dedicato (es. `mbus`) in *Impostazioni → Persone → Utenti*.

## 3. Installazione sul Raspberry

```bash
sudo apt update && sudo apt install -y git
git clone https://github.com/fcatelli64/Mbus-reader.git
cd Mbus-reader
sudo ./install.sh
sudo nano /etc/mbus-reader/config.yaml      # dati MQTT e contatori
```

Lo script installa il programma in `/opt/mbus-reader`, crea l'utente di
servizio `mbus`, la configurazione e il servizio systemd (non ancora avviato).
Per aggiornare in futuro: `git pull && sudo ./install.sh`.

## 4. Prima prova

```bash
sudo -u mbus mbus-reader -c /etc/mbus-reader/config.yaml read --raw
```

Deve comparire la tabella dei valori. Se va in timeout:

- `mbus-reader -c … -v read` mostra i byte trasmessi e ricevuti;
- `mbus-reader -c … scan` cerca il contatore sugli indirizzi 0–250;
- prova `baudrate: 300` o `9600`;
- con un solo contatore collegato, togli `secondary_address` dalla
  configurazione: viene usato l'indirizzo 254, a cui risponde qualsiasi contatore;
- controlla che l'adattatore sia un *master* M-Bus (deve fornire circa 30 V sul bus).

La riga `RAW:` è il telegramma grezzo: conservala, serve per ogni diagnosi
(`mbus-reader decode <hex>` la decodifica anche senza contatore).

Poi una pubblicazione di prova: `mbus-reader -c … run --once`. In Home
Assistant il dispositivo compare sotto *Impostazioni → Dispositivi e servizi → MQTT*.

## 5. Servizio

```bash
sudo systemctl start mbus-reader
journalctl -u mbus-reader -f
```

## Più contatori

I contatori si collegano tutti in parallelo sugli stessi due fili del bus.
Non serve riprogrammarli: ognuno viene interrogato con il proprio numero di
serie (indirizzo secondario), stampato sul frontale. Basta aggiungere un blocco
per contatore sotto `meters:` e riavviare il servizio.

Verifica che l'adattatore USB/M-Bus sia dichiarato per almeno 6 dispositivi
(ogni contatore assorbe circa 1,5 mA dal bus).

## Preparare Home Assistant senza contatori

Su qualsiasi PC con Python (non serve il Raspberry né l'adattatore):

```bash
pip install .
mbus-reader -c config.yaml simulate      # pubblica dati finti ogni 60 s; Ctrl+C per fermare
mbus-reader -c config.yaml dashboard > dashboard.yaml
```

- `simulate` crea in Home Assistant gli stessi dispositivi ed entità che
  creeranno le letture vere (stessi identificativi, basati sul numero di
  serie), con temperature, portata e potenza inventate. **Energia e volume
  restano "sconosciuto"** di proposito: valori finti sporcherebbero le
  statistiche dei consumi.
- `dashboard` stampa una vista con una sezione per contatore più il confronto.
  In Home Assistant: nuova dashboard → *Modifica* → ⋮ → *Editor di
  configurazione testuale* → incolla il contenuto.

Quando arrivano i contatori veri non c'è nulla da rifare: le entità sono le
stesse e iniziano a ricevere i dati reali.

## Lettura con testina ottica

Il SensoStar 2 ha anche un'interfaccia ottica sul frontale (la finestrella
rotonda), che parla lo stesso protocollo M-Bus. Con una testina IR a 3,3 V
(IEC 62056-21, uscita seriale TTL) collegata ai pin del Raspberry si può
leggere il contatore senza cavo M-Bus: utile per le prove, **non** per la
lettura continua, perché l'interfaccia ottica va attivata a mano e consuma batteria.

Collegamento ai pin del Raspberry Pi 3:

| Testina | Raspberry |
|---|---|
| VCC 3,3 V | pin 1 (3V3) — **mai** i pin 2/4 a 5 V |
| GND | pin 6 |
| TX (dati dalla testina) | pin 10 (GPIO15, RXD) |
| RX (dati verso la testina) | pin 8 (GPIO14, TXD) |

Preparazione (una volta sola):

```bash
sudo raspi-config nonint do_serial_hw 0      # abilita la porta seriale
sudo raspi-config nonint do_serial_cons 1    # niente console di login sulla seriale
echo "dtoverlay=disable-bt" | sudo tee -a /boot/firmware/config.txt
sudo reboot
```

L'ultima riga spegne il Bluetooth del Pi 3: è necessario, perché la porta
seriale che resta libera altrimenti non supporta la parità richiesta da M-Bus.

Nella configurazione: `port: /dev/serial0`, `baudrate: 2400`, senza `wakeup`.
Procedura verificata su un SensoStar 2 del 2016:

1. premi il tasto del contatore: l'interfaccia ottica resta attiva 60 secondi;
2. appoggia la testina sulla finestrella. **Nel contatore i due LED sono uno
   sopra l'altro**: se nella testina sono affiancati, va ruotata di un quarto
   di giro (cavo di lato);
3. lancia `mbus-reader -c … read --raw`.

Con tutti i contatori elencati nella configurazione (nome e numero di serie),
`mbus-reader -c … optical` fa tutto da solo: cerca la risposta, riconosce il
contatore dal numero di serie, mostra i valori e li pubblica su Home Assistant
sotto il nome giusto. Va ripetuto contatore per contatore.

Per trovare la posizione, `mbus-reader -c … aim` invia richieste a ripetizione
e segnala subito quando il contatore risponde. Il contatore ammette al massimo
300 letture ottiche al giorno. `probe` e l'opzione `wakeup` servono solo per
altri modelli che richiedono una sequenza di risveglio.

## Pannello per smartphone

`homeassistant/calore-panel.js` è un pannello autonomo per Home Assistant: una
pagina principale con la potenza totale e un riquadro per contabilizzatore, più
una pagina di dettaglio per ciascuno (valori istantanei, energia, potenza delle
ultime 24 ore, consumi degli ultimi 6 mesi). Non ha barra superiore e non
richiede HACS né altre integrazioni.

1. Copia `calore-panel.js` nella cartella `www` della configurazione di Home
   Assistant (`/config/www/`; se la cartella non esiste, creala).
2. Genera la configurazione con `mbus-reader -c /etc/mbus-reader/config.yaml panel`
   e incollala in fondo a `configuration.yaml`. In `name` puoi cambiare il testo
   mostrato (es. "Di Pietro"); `id` deve restare com'è.
3. Riavvia Home Assistant: nella barra laterale compare "Calore".

Opzioni utili in `config:`:

- `weather: weather.nome_entita` per scegliere l'entità meteo (di default la prima disponibile);
- per contatore, `entities: {cooling: sensor.xxx}` per indicare l'entità
  dell'energia di raffrescamento (compaiono il secondo contatore e le barre blu);
  con le altre chiavi (`energy`, `power`, `flow`, `t_in`, `t_out`) si può
  sostituire qualsiasi entità.
- per contatore, `entities: {water_hot: sensor.xxx, water_cold: sensor.yyy}` per
  i volumi dei due ingressi impulsi (acqua calda e fredda dell'appartamento);
  di default `sensor.<id>_acqua_calda` e `sensor.<id>_acqua_fredda`;
- per contatore, `water_offset: {hot: 12.34, cold: 56.78}` (m³) per allineare la
  lettura mostrata al rullo del contatore meccanico.

- `tariff:` per i prezzi delle fasce nel grafico del costo del calore prodotto
  dalla pompa di calore: un numero in €/kWh oppure un'entità, per esempio
  `tariff: {f1: sensor.pun_fascia_f1, f2: sensor.pun_fascia_f2, f3: sensor.pun_fascia_f3}`;
  per passare dal PUN al prezzo finale: `losses` (perdite di rete in %, il
  "lambda" del contratto), `extra` (€/kWh di spread, dispacciamento, rete, oneri
  e accise) e `vat` (IVA in %). Prezzo = (PUN × (1 + losses) + extra) × (1 + vat).
  Le quote fisse e di potenza non dipendono dall'ora e restano fuori dal
  grafico; entrano invece nel riquadro *Bolletta elettrica* della pagina
  principale. Se in Home Assistant esistono i sensori del calcolo della
  bolletta (`sensor.pdc_totale_bolletta`, `sensor.pdc_contatore_mese`,
  `sensor.pdc_vendita_consumi`, `sensor.pdc_rete_consumi`,
  `sensor.pdc_quota_potenza`, `sensor.pdc_quota_fissa`, `sensor.pdc_accise`,
  `sensor.pdc_iva_bolletta`, `sensor.pdc_totale_mese_precedente`; nomi
  modificabili con la sezione `bill:`), il riquadro ne mostra gli elementi
  essenziali. In loro assenza ripiega su una stima propria, dichiarata come
  tale, dell'importo maturato dal 1° del mese a questo momento, senza
  proiezioni: energia consumata ai prezzi delle fasce, quota potenza sul
  picco raggiunto e quote fisse, queste due in proporzione ai giorni trascorsi.
  Si regolano con `fixed` (€/mese, predefinito 14.24) e `power_fee` (€/kW al
  mese, predefinito 4.2667), IVA esclusa. Serve `heat_pump.energy`;
  con `mono: sensor.pun_mono_orario` si imposta il prezzo della tariffa mono
  oraria. Nel riquadro del costo un selettore fa scegliere tra "Mono oraria" e
  "A fasce" e viene mostrato un solo grafico; la scelta è ricordata sul
  dispositivo di chi guarda, e `default: mono` (o `bands`, `pun`) fissa quella
  iniziale. Il terzo pulsante, "PUN", usa il prezzo di ogni singola ora, come
  nelle bollette a prezzo dinamico: lo legge dagli attributi dell'entità del
  PUN orario (`pun: sensor.xxx`; in mancanza prova `sensor.pun_orario_2` e
  `sensor.pun_orario`). Finché i prezzi di domani non sono pubblicati, verso
  le 14, il grafico mostra solo le barre di oggi;
- `heat_pump:` per la temperatura dell'acqua prodotta dalla pompa di calore
  (`water_heat: 40`, `water_cool: 7`) e per forzare `mode: heat` o `mode: cool`;
  con `energy: sensor.xxx` (energia elettrica assorbita dalla pompa, in kWh)
  compare il grafico *Rendimento e consumo elettrico*: barre con i kWh
  elettrici e linea con il rendimento reale, cioè l'energia termica misurata da
  tutti i contabilizzatori divisa per quella elettrica. Tre periodi: 24 ore
  (linea con il rendimento di ogni ora; il valore medio in alto è sulle 24 ore),
  30 giorni e anno, con le frecce per scorrere giorni, mesi e anni passati.
  Se qualche contabilizzatore non ha trasmesso per tutto il periodo, un avviso
  segnala che il rendimento è sottostimato; con `power: sensor.xxx` (potenza elettrica assorbita)
  il riquadro della potenza termica mostra anche l'assorbimento elettrico
  istantaneo: toccandolo si apre il grafico della potenza delle ultime 12 ore; con `peak: sensor.picco_potenza_quarto_orario_mese`
  compare il picco del mese nel quarto d'ora. Quest'ultimo sensore è definito
  in `homeassistant/packages/picco_potenza.yaml`, da copiare nella cartella
  `packages` di Home Assistant: registra la potenza media più alta su un
  quarto d'ora nel mese e conserva il valore del mese precedente; con
  `base_load: 110` (W) si tolgono dal consumo elettrico i carichi fissi che
  stanno sullo stesso contatore ma non fanno parte dell'impianto (luci delle
  scale e simili), così il rendimento riguarda solo pompa di calore e circolatori;
- `latitude`/`longitude` per le previsioni meteo, se diverse dalla posizione di
  Home Assistant.

Nella pagina di ogni condomino, il riquadro *Costo stimato* confronta due
valori per il mese in corso. Il primo valuta ogni kWh di calore al prezzo
dell'energia di quell'ora (storico orario del PUN) diviso il rendimento
effettivo dell'impianto in quell'ora, cioè calore misurato da tutti i
contabilizzatori diviso elettricità assorbita (nelle ore in cui la pompa non
assorbe si usa quello delle 24 ore); dove manca la misura elettrica
ripiega sul rendimento stimato dalla temperatura esterna (Open-Meteo), e
dice se le proprie ore di consumo costano più o meno della media del
condominio. Il secondo è la quota della bolletta elettrica in proporzione al
calore consumato. Sono stime indicative, non una ripartizione delle spese.

Sotto i riquadri dei condomini, il grafico *Costo del kWh termico* mostra ora
per ora, per oggi e domani, quanto costa un kWh di calore (o di freddo) prodotto
dalla pompa di calore: prezzo della fascia F1/F2/F3 (con domeniche e festivi
nazionali in F3) diviso per il COP stimato con la temperatura esterna prevista
da Open-Meteo. Il COP viene dalle tabelle di resa della Galletti MCP 032 H0
nel manuale tecnico (potenza resa / assorbita, pompa inclusa), interpolate tra
temperatura dell'aria e dell'acqua, con i coefficienti di sbrinamento del
costruttore (0,90-0,94 tra −5 e +5 °C). Il grafico a fascia unica fa lo stesso
calcolo con un solo prezzo per tutte le ore. È una stima, non una misura.

La pagina principale mostra la potenza totale, l'energia e l'acqua del mese in
corso; il pulsante *Annuale* apre i grafici mese per mese (riscaldamento,
raffrescamento, acqua) sommati su tutti i contabilizzatori.

Aprendo `/calore?demo` il pannello mostra dati di esempio. Dopo aver aggiornato
il file, aumenta il numero in `?v=1` e riavvia, altrimenti il browser usa la
copia vecchia. Su smartphone la barra laterale è già nascosta; su PC si può
nascondere dal profilo utente ("Nascondi sempre la barra laterale").

## Lettura a richiesta e allineamento dei contatori dell'acqua

Con il servizio continuo attivo, ogni contabilizzatore ha in Home Assistant:

- un pulsante **Leggi ora**, che fa partire subito una lettura M-Bus di quel
  contabilizzatore senza aspettare il giro successivo;
- due campi **lettura reale** (acqua fredda e calda), modificabili.

Il contabilizzatore conta gli impulsi dei contatori dell'acqua a partire da un
valore che può differire di qualche decina di litri da quello del contatore
fisico. Per allineare: premi *Leggi ora*, leggi il contatore fisico e scrivi
il valore nel campo *lettura reale*. Il programma rilegge il contabilizzatore,
memorizza la differenza in `/var/lib/mbus-reader/state.json` e da quel momento
mostra la lettura corretta (anche nel pannello per smartphone).

La correzione riguarda solo la lettura mostrata: i sensori *Acqua fredda* e
*Acqua calda*, da cui si calcolano i consumi, restano il conteggio originale,
così l'allineamento non genera consumi fittizi.

`mbus-reader -c … dashboard` genera anche la vista "Allineamento acqua" con
pulsante, campi e conteggi di tutti i contabilizzatori.

## Note

- **Frequenza di lettura**: il manuale del SensoStar 2/2+ (certificato PTB025)
  limita le letture giornaliere in base al numero di contatori sul bus. Con
  indirizzo secondario: 275 al giorno con 3 contatori, 170 con 20; con
  indirizzo primario 655 e 485. Le letture non usate si accumulano. Il default
  di una lettura ogni 15 minuti (`poll_interval: 900`, 96 al giorno) resta
  ampiamente entro il limite; sotto i 10 minuti è meglio non scendere.
- **Interfaccia ottica**: al massimo 300 letture al giorno.
- **Indirizzo primario** di fabbrica: 0, uguale per tutti i contatori; per
  questo con più contatori si usa l'indirizzo secondario (numero di serie).
- **Cavo del contatore** (versione M-Bus + 2 ingressi impulsi, 6 fili): grigio
  e rosa sono l'M-Bus; bianco/marrone e giallo/verde sono i due ingressi impulsi.
- Mentre il contatore comunica via M-Bus, tasto e interfaccia ottica non sono
  utilizzabili, e viceversa.
- **Pannello Energia**: l'entità *Energia* (kWh, `total_increasing`) è già
  utilizzabile nelle statistiche di Home Assistant.
- I valori storici (data di riferimento, mesi precedenti) e i dati di servizio
  sono creati come entità *diagnostiche*.
- Se il servizio si ferma o un contatore non risponde per 3 letture di fila,
  le sue entità diventano "non disponibile".

## Sviluppo

```bash
pip install -e ".[dev]"
pytest
```
