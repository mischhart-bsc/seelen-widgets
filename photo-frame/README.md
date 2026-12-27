# Photo Frame

Shows the photos of a folder in 22 drawn frames, 8 of them heart-shaped, or in your own PNG frames.

![Eight heart-shaped photo frames](../docs/photo-frame.png)

- **Photos:** all pictures in `Pictures\Album` and its subfolders. Right-click > Album chooses another folder.
- **File types:** `.jpg`, `.jpeg`, `.png`, `.webp` and `.gif`, in lower case. Seelen UI blocks others, such as `.JPG`.
- **Your own frames:** put PNG files with a transparent centre into `Pictures\Frames`, then right-click > My frames.
- **Several frames:** you can hang more than one, each with its own place and size.

| Action | Result |
| --- | --- |
| Drag | Move |
| Drag a corner, or mouse wheel | Resize |
| Double-click | Next photo |
| Right-click | Menu |

## HEIC, .JPG and Google Photos

`extras/import_photos.py` converts a folder or a zip file from Google Photos into pictures the widget can show:

```
uv run import_photos.py "C:\Users\you\Downloads\Album.zip"
```
