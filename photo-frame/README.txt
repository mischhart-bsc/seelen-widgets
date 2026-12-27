PHOTO FRAME FOR SEELEN UI  (version 2.1, needs Seelen UI 2.8.12 or newer)

INSTALL
1. Press Windows + R, paste this line and press Enter:
   %APPDATA%\com.seelen.seelen-ui\widgets
2. Copy the folder "bilderrahmen" from this zip file into it.
   If it is already there, replace the files.
3. Quit Seelen UI and start it again.
4. Seelen settings > Widgets > Photo Frame > enable.

PHOTOS
The frame shows the photos in Pictures\Album, including subfolders.
Right-click > Album to choose a different one.
Seelen only allows .jpg, .jpeg, .png, .webp and .gif, in lower case.
For HEIC, .JPG or a zip from Google Photos, use extras/import_photos.py from the
source code repository.

YOUR OWN FRAMES
Put PNG files into Pictures\Frames, then right-click > My frames.
The centre and everything outside the frame must be transparent.
The widget finds the opening by itself and fits the photo into it.

CONTROLS
Drag             move (snaps to the screen edge)
Drag a corner    resize
Mouse wheel      resize
Double-click     next photo
Right-click      menu: frames, album, timing, layer, more frames ...

The first time you change something in the menu, Seelen asks whether the
widget may change the configuration. Choose Yes to keep your choice.

Colour, tilt, shadow, opacity, caption and more are in the Seelen settings
of the "Photo Frame" widget.

In "Click-through" mode the frame no longer reacts to right-clicks either.
Switch back in the Seelen settings.
