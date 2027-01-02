# Release checklist

Nothing has been released. Public release needs the owner's approval.

1. **On Windows**, in the folder with `Frostwater Siege.exe`, run `& ".\Frostwater Siege.exe" --smoke-test | Out-Host; $LASTEXITCODE` in PowerShell. It starts a battle, saves and quits. Expect `SMOKE OK` and `0`. It uses save slot 1, so do this before playing, or set `$env:FROSTWATER_DATA="$env:TEMP\fw"` first.
2. Install with the Setup file, play the first battle with the mouse, quit mid-battle, reopen, choose *Continue*.
3. Turn on Settings > *Show frame rate*. In The Bridgewarden, note the rate at 1920×1080 on Balanced, High and Cinematic.
4. Listen to music and effects in each region, and check the volume sliders.
5. Play a battle with a real controller.
6. Uninstall. Check that `%APPDATA%\Frostwater Siege\saves` remains.
7. Have at least three people who have not seen the game play the first region. Note where they get stuck.
8. Choose a licence. Consider code signing (paid, so not done here).
