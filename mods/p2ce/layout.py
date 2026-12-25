"""Translate the Source 2 HUD's flow and selector rules for Strata Panorama."""
from xml.etree import ElementTree as ET


def stack(parent, children):
    # Strata doesn't have ignore-parent-flow. Flow the content separately so
    # later siblings like menus and date pickers overlay it without resizing it.
    wrapper = ET.Element("Panel", {"class": "ContentStack"})
    for child in children:
        parent.remove(child)
        wrapper.append(child)
    parent.insert(0, wrapper)


def adapt(ui, css):
    # Strata shares dialog variable names across layouts. Loading CS2's {s:text}
    # first breaks Settings' {s:Text} tabs. Our controller sets Label.text directly.
    for label in ui.findall(".//Label[@text='{s:text}']"):
        label.set("text", "")
    root = ui.find(".//*[@id='root']")
    stack(root, root[:2])
    date = ui.find(".//*[@id='view_date']")
    stack(date, date[:-1])
    for title in ui.findall(".//*[@class='NavigationGroup']")[1:]:
        title.set("class", "NavigationGroup NextGroup")
    # Strata applies a percentage maximum to the control's own size at
    # each layout pass. Keep the authored widths in its 1080-unit viewport.
    for limit in (30, 48, 79, 90, 94):
        css = css.replace(f"max-width: {limit}%;", "")
    # The game's fallback font maps × and ÷ to gamepad glyphs.
    css = css.replace('"Selawik", "Segoe UI", "Noto Sans", Arial, sans-serif', '"Noto Sans"')
    # No :not or :first-child. The controller mirrors the dynamic selectors.
    return (css.replace("ignore-parent-flow: true;", "")
            .replace("ignore-parent-flow: false;", "")
            .replace("layout-position: fixed;", "")
            .replace(".NavigationGroup:not(:first-child)", ".NavigationGroup.NextGroup")
            .replace(".DateFields > .DateFieldTitle:not(:first-child)", "#date_field_to")
            .replace(".Secret:not(.Earned)", ".Secret.Locked")
            .replace(".AwardCopy:not(.AwardSecret)", ".AwardCopy")
            .replace(".CompactOnly:not(.Hidden)", ".CompactOnly")
            .replace(".CollectionsDock:not(.DrawerOpen)", ".CollectionsDock.DrawerClosed")
            .replace(".GraphView:not(.GraphEditorSelected)", ".GraphView.PlotSelected")
            + """
.ContentStack { width: 100%; height: 100%; flow-children: down; }
.CalculatorRoot, .DateView, .ConverterView { flow-children: none; }
.Secret.Locked .AwardCopy.AwardSecret { visibility: visible; }
.AspectRatio4x3 .CompactOnly.Hidden { visibility: collapse; }
.AspectRatio4x3 .Workspace { flow-children: none; }
.AspectRatio4x3 .Calculator { width: 100%; }
""")
