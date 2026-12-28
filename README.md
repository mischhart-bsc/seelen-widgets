# Seelen widgets

Three widgets for [Seelen UI](https://github.com/eythaann/Seelen-UI), the customisable desktop environment for Windows. They float above your windows or sit on the desktop behind them.

| Widget                     | What it does                                                                      |
| -------------------------- | --------------------------------------------------------------------------------- |
| [Photo Frame](photo-frame) | Shows your photos in 22 drawn frames, 8 of them hearts, or in your own PNG frames |
| [Lyrics](lyrics)           | Shows the synced lyrics of the current song on top of all windows                 |
| [Ambience](ambience)       | Mixes rain, thunder, crackling fire and calm music                                |

### Photo Frame

![Eight heart-shaped photo frames](docs/photo-frame.png)

### Lyrics

![The four lyrics styles: outline, glass bar, neon and paper](docs/lyrics.png)

### Ambience

![Scenes, mixer and options of the Ambience widget](docs/ambience.png)

## Install

You need Seelen UI 2.8.12 or newer.

1. Download the zip file of a widget from the Releases page of this repository and unpack it.
2. Press `Windows + R`, paste `%APPDATA%\com.seelen.seelen-ui\widgets` and press Enter.
3. Copy the widget's folder into it.
4. Quit Seelen UI and start it again.
5. Turn the widget on in the Seelen settings under **Widgets**.

## Privacy

- **Photo Frame** uses no internet connection.
- **Ambience** from the Seelen marketplace downloads each recording once from this repository on GitHub (or jsDelivr, if GitHub cannot be reached). The version from the Releases page contains them and needs no internet.
- **Lyrics** sends title, artist and length of the current song to [lrclib.net](https://lrclib.net) to find the lyrics.

## Build it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm test
```

This builds all widgets, runs the tests and puts the finished folders into `photo-frame/dist`, `lyrics/dist` and `ambience/dist`.

The usage tests run a widget in Chrome against a simulated Seelen UI. They need Python with `playwright`, `pyyaml` and `numpy`:

```
python ambience/test/e2e.py
```

## Problems and ideas

Please open an issue. Include your Seelen UI version and what you did just before the problem appeared.

## Licence

The code is licensed under [AGPL-3.0-only](LICENSE), like the Seelen UI library it uses. If you share a changed version, share its source code under the same licence.

The recordings in `ambience/sounds` are not covered by it. They have their own authors and licences, listed in [SOUND-CREDITS.txt](ambience/SOUND-CREDITS.txt).

This is an independent project and not affiliated with Seelen.
