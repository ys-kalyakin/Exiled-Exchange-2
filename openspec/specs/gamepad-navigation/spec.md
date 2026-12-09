# gamepad-navigation Specification

## Purpose
Delivers raw gamepad button events from the main process (`main/src/shortcuts/Shortcuts.ts`) to the renderer over the event bus while the overlay is active, and provides gamepad (and keyboard) navigation inside overlay windows (`renderer/src/web`), starting with the price check window: a shared input-intent layer, focus layering, two-level focus movement, control activation, and a back chain on the B button.

## Requirements

### Requirement: Gamepad event forwarding while overlay is active
While the overlay is in the interactive (active) state, main SHALL forward gamepad button press and release events to connected clients as a `MAIN->CLIENT::gamepad-input` event carrying the raw button name and the phase (`down` or `up`). While the overlay is not active, no button events SHALL be forwarded. Registered shortcut combinations ("modifier + action key", the modifier being the first listed button) SHALL NOT block their action keys from being forwarded: an action key SHALL be forwarded while its modifier is not held, and SHALL NOT be forwarded while its modifier is held (the combination is being assembled). A combination's action SHALL fire only when the assembly was modifier-first; if an action key was pressed before its modifier, the single-press delivery has already happened and the combination action SHALL be suppressed for that assembly. During gamepad capture mode all buttons SHALL be forwarded regardless (see the shortcut-hotkeys specification).

#### Scenario: D-pad press with active overlay
- **WHEN** the overlay is active and the user presses the d-pad down button
- **THEN** clients receive a gamepad-input event with button `DPAD_DOWN` and phase `down`, and later an event with phase `up`

#### Scenario: Passive overlay
- **WHEN** the overlay is in pass-through state and the user presses any non-combo gamepad button
- **THEN** no gamepad-input event is emitted

#### Scenario: Action key pressed alone
- **WHEN** the overlay is active and the user presses the action key of a registered combination (for example `X` of `R3 + X`) while its modifier is not held
- **THEN** the press and release are forwarded as gamepad-input events, so the button's overlay shortcut (search) executes

#### Scenario: Action key pressed while its modifier is held
- **WHEN** the user holds the modifier (`R3`) and then presses the action key (`X`) of a registered combination
- **THEN** the action key's press is not forwarded, and the combination fires (for example the item-check widget opens)

#### Scenario: Reverse-order assembly suppresses the combination
- **WHEN** the user presses the action key (`X`) first and then the modifier (`R3`) so the combination assembles in reverse order
- **THEN** the action key's single-press delivery was already forwarded and the combination's action is suppressed, so exactly one action results

#### Scenario: Combination assembled modifier-first still fires after reverse-order test
- **WHEN** the modifier is held and the action key is pressed again after a released chord
- **THEN** the combination fires again (repeat chords keep working)

#### Scenario: Combo participant button
- **WHEN** the user presses a button that is part of a registered gamepad combination (for example `RT` of `R3 + RT`)
- **THEN** the button is forwarded when its modifier is not held (it keeps its overlay shortcut role), and is not forwarded while the modifier is held (the chord is being assembled and will fire)

#### Scenario: Combo participant during capture mode
- **WHEN** gamepad capture mode is enabled (settings window shown) and the user presses any button that participates in a combination
- **THEN** the press and release are forwarded as gamepad-input events despite participating in a combination

### Requirement: Shared navigation intent layer
The renderer SHALL process gamepad-input events and keyboard directional keys through a single navigation-intent layer, so gamepad and keyboard produce the same navigation behavior. Directional input held beyond an initial delay SHALL auto-repeat at a fixed interval until released. The button-to-intent assignment, the repeat delay and interval, and whether gamepad navigation is enabled SHALL come from the renderer configuration; the keyboard bindings SHALL stay fixed.

#### Scenario: Gamepad and keyboard produce the same movement
- **WHEN** the user presses d-pad down on the gamepad, and separately the keyboard ArrowDown, in the same window state
- **THEN** both inputs move the focus one row down

#### Scenario: Held direction repeats
- **WHEN** the user holds d-pad down (or keyboard ArrowDown)
- **THEN** focus movement repeats after the configured repeat delay and continues at the configured repeat interval until release

#### Scenario: Configured button assignment
- **WHEN** the configuration assigns an intent to a button that previously had none (or removes a default assignment)
- **THEN** navigation follows the configured assignment after the config is saved

#### Scenario: Navigation disabled
- **WHEN** gamepad navigation is disabled in the configuration and the user presses a d-pad button while the overlay is active
- **THEN** no focus indicator appears and no gamepad input moves focus; keyboard arrows keep working

### Requirement: Focus layer selection
Navigation intents SHALL be delivered only to the topmost active overlay window as tracked by the widget manager. Windows underneath or hidden windows SHALL NOT react to navigation input.

#### Scenario: Price check over a widget
- **WHEN** the price check window is open above other overlay widgets and the user presses d-pad down
- **THEN** only the price check window moves focus; underlying widgets are unaffected

### Requirement: Two-level focus navigation in price check
Within the price check window, up/down SHALL move focus between filter rows and left/right SHALL move focus between the controls of the current row, in the order declared by the window's content. Navigation SHALL be lazy: opening the window SHALL NOT display a focus indicator, and the first directional press SHALL place focus on the remembered row for the shown item (see Focus memory), or on the first row when nothing is remembered.

#### Scenario: First press enters navigation
- **WHEN** the price check window opens and the user presses d-pad down for the first time
- **THEN** focus is placed on the first filter row and the focus indicator becomes visible

#### Scenario: Moving within a row
- **WHEN** a filter row with several controls (checkbox, numeric inputs, dropdown) is focused and the user presses d-pad right
- **THEN** focus moves to the next control of the same row, and d-pad left moves back

#### Scenario: Reaching the end of rows
- **WHEN** the last navigable row (including the Search control) is focused and the user presses d-pad down
- **THEN** focus stays on the last row

### Requirement: Focus indicator and activation
The focused control SHALL be visually indicated by a dedicated focus class. The activation button (gamepad A, keyboard Enter) SHALL activate the focused control: a click for buttons and checkboxes, and a programmatic value change with a change event for native select elements, whose option list SHALL be stepped with left/right instead of opened.

#### Scenario: Toggle a filter checkbox
- **WHEN** a filter checkbox is focused and the user presses A
- **THEN** the checkbox toggles exactly as with a mouse click and the filter updates

#### Scenario: Step a dropdown value
- **WHEN** a native select is focused and the user presses d-pad left or d-pad right
- **THEN** the select's value changes to the previous or next option and a change event is dispatched; the native dropdown popup does not open

#### Scenario: Activate Search
- **WHEN** the Search control is focused and the user presses A
- **THEN** the search executes exactly as if clicked with the mouse

### Requirement: Back chain on the B button
While the overlay is active, the B button SHALL close the topmost closeable target: an open popover, otherwise the active overlay window, closed the same way as its own close button. If no popover or window can be closed, the renderer SHALL request main to close (unpin) the overlay.

#### Scenario: Close a popover
- **WHEN** a popover is open in the price check window and the user presses B
- **THEN** the popover closes and the window stays open

#### Scenario: Close the price check window
- **WHEN** no popover is open, the price check window is shown, and the user presses B
- **THEN** the price check window closes exactly as when its close button is pressed (in the default configuration this returns focus to the game and unpins the overlay)

#### Scenario: Unpin the overlay
- **WHEN** the overlay is active with no popover and no closable window, and the user presses B
- **THEN** the renderer sends a close-overlay request to main and the overlay returns to pass-through state

### Requirement: Focus index stability on content change
When the focused control is removed from the DOM (for example after a filter change re-renders the list), the navigation index SHALL clamp to the nearest remaining control instead of pointing outside the navigable set.

#### Scenario: Focused checkbox disappears
- **WHEN** the focused checkbox row is removed after a filter change and the user presses a direction key
- **THEN** focus lands on the nearest remaining row in the movement direction

### Requirement: Navigable windows beyond price check
The renderer SHALL register the settings window, the item-check widget (map check and plain item info), and the widget menu as navigable scopes, and SHALL register the remaining widgets that contain controls (item search, stash search, notepad, stopwatch, library, image strip) so their controls are reachable from the pad. Navigation intents SHALL be delivered to the topmost shown registered window as today; windows that are not registered SHALL remain non-navigable.

#### Scenario: Settings window receives navigation
- **WHEN** the settings window is the topmost shown window and the user presses d-pad down
- **THEN** focus is placed inside the settings window (its menu and controls participate in navigation)

#### Scenario: Map check widget receives navigation
- **WHEN** the map check widget is shown and the user presses d-pad down
- **THEN** focus is placed on the first navigable row of the map check widget (profile buttons or the first stat row)

#### Scenario: Widget menu receives navigation
- **WHEN** the overlay is active with the widget menu as the only shown window and the user presses d-pad down
- **THEN** focus is placed on a widget toggle button of the menu

#### Scenario: Unregistered surface stays inert
- **WHEN** the topmost shown window is a widget without any navigable scope and the user presses a directional button
- **THEN** no focus indicator appears and no window reacts

### Requirement: DOM-derived rows for windows without markers
Scopes that opt in to DOM-derived rows SHALL be navigable without `data-gp-row` markers: the focus engine SHALL group visible, enabled controls by their nearest common container into rows. Explicit `data-gp-row` markers, where present in such a window, SHALL take precedence over the synthesized grouping.

#### Scenario: Settings page without markers
- **WHEN** a settings page renders only plain layout containers around its controls and the user navigates with d-pad down
- **THEN** each group of controls sharing a container is focused as one row, moving through the page in document order

#### Scenario: Marked rows keep precedence
- **WHEN** a scope with DOM-derived rows also contains a `data-gp-row` element
- **THEN** that element is used as one row as-is instead of being re-grouped by the synthesized grouping

#### Scenario: Price check behavior unchanged
- **WHEN** the price check window (which relies on explicit markers only) is navigated
- **THEN** its rows and controls are exactly as before this change

### Requirement: Focused control scrolling
When the focused control lies outside the visible area of a scrollable container, moving focus to it SHALL scroll it into view (nearest edge), so navigation works in windows taller than the viewport.

#### Scenario: Settings pane scrolls to the focused control
- **WHEN** focus moves to a control below the visible area of the settings page pane
- **THEN** the pane scrolls just enough to show the focused control

### Requirement: Navigation suppressed during combo capture
While a gamepad combo capture is armed (a binding input in the settings window is recording), gamepad buttons SHALL NOT produce navigation intents; keyboard navigation SHALL be unaffected. When the capture ends or times out, gamepad navigation SHALL resume.

#### Scenario: D-pad press while capturing a combo
- **WHEN** a combo capture is armed and the user presses d-pad buttons to record a combo
- **THEN** the focus in the settings window does not move and no control is activated

#### Scenario: Navigation resumes after capture
- **WHEN** the capture commits (or is cancelled or times out) and the user presses d-pad down
- **THEN** gamepad navigation moves the focus as usual

### Requirement: Back chain closes the newly navigable windows
On the B button, the topmost open popover SHALL close first. Otherwise the B button SHALL close the topmost navigable window the same way as its own close control: the item-check widget (map check or item info) is hidden, the settings window is closed as Cancel. A window without its own close control (the widget menu) SHALL NOT be closed by B; the back chain falls through to requesting main to unpin the overlay.

#### Scenario: B hides the map check widget
- **WHEN** the map check widget is shown, no popover is open, and the user presses B
- **THEN** the map check widget is hidden exactly as when its own close button is pressed, and the overlay stays pinned

#### Scenario: B cancels the settings window
- **WHEN** the settings window is shown and the user presses B
- **THEN** the settings window closes as when its own close (Cancel) control is pressed

#### Scenario: B over the widget menu unpins the overlay
- **WHEN** only the widget menu is shown, no popover is open, and the user presses B
- **THEN** the renderer requests main to unpin the overlay and the menu stays shown

#### Scenario: B closes the menu popover first
- **WHEN** the widget menu's add-widget popover is open and the user presses B
- **THEN** the popover closes and the menu stays shown

### Requirement: Gamepad opening of the map check widget
The item-check widget (map check and plain item info) SHALL be openable from the pad: its widget config carries a gamepad combo (bound through the hotkey editor, non-empty by default) that copies the item under the cursor the same way as its keyboard hotkey. When the copy is triggered by the gamepad combo, the overlay SHALL become interactable, so the pad can navigate the shown widget immediately. The keyboard-triggered flow SHALL keep its current focus behavior.

#### Scenario: Open map check from the pad in game
- **WHEN** the game is focused (the overlay is passive) and the user presses the item-check gamepad combo while pointing at a waystone
- **THEN** the map check widget shows the waystone stats and the overlay is interactable, with no keyboard input involved

#### Scenario: Keyboard flow unchanged
- **WHEN** the user triggers the item-check copy with its keyboard hotkey
- **THEN** the overlay focus behaves exactly as before this change (the widget shows pass-through, the game keeps focus)

#### Scenario: First session
- **WHEN** the overlay has not been used recently in this session and the user presses the item-check gamepad combo
- **THEN** the overlay still becomes interactable (the pin is not suppressed by the recent-use gate)

### Requirement: Map check rows and color activation
Within the shown map check widget, the profile buttons and every recognized stat row SHALL be navigable rows: up/down moves focus between them, left/right moves between the row's controls, and the activation button (gamepad A, keyboard Enter) on a stat row's color button SHALL cycle the row's decision color exactly as a mouse click does. The eye toggle of a stat row SHALL be reachable with left/right and activatable with A.

#### Scenario: Cycle a stat color with A
- **WHEN** a stat row is focused and the user presses A
- **THEN** the row's decision color cycles (normal → good → warn → danger) exactly as when the row is clicked with the mouse

#### Scenario: Reach the eye toggle
- **WHEN** a stat row is focused and the user presses d-pad right
- **THEN** focus moves to the row's eye toggle, and A toggles the seen status

### Requirement: Focus indicator persists across activation
After the activation button activates the focused control, the focus indicator SHALL remain on the control that is still focused, even when the activation re-renders the control with a different class binding (a stat color cycle, a profile selection, a menu toggle). The indicator SHALL only move or clear when focus moves or the window hides.

#### Scenario: Ring survives a color cycle
- **WHEN** a stat row's color button is focused and the user presses A to cycle the color
- **THEN** the focus ring stays visible on that button after the row re-renders with its new color class

#### Scenario: Ring survives a settings page switch
- **WHEN** a settings menu entry is focused and the user presses A
- **THEN** the focus ring stays visible on that entry after it re-renders with the active class

### Requirement: Shortcut button actions
The navigation layer SHALL support shortcut action intents besides movement, activation and back. The default assignments SHALL be: X executes the price check Search, Y toggles the trade browser, LB switches to the next price-check preset (wrapping around), and RB jumps to the first row of the next filter section (wrapping around). Action intents SHALL be delivered to the topmost navigable window regardless of whether navigation focus is engaged.

#### Scenario: X executes Search
- **WHEN** the price check window is shown with a parsed item and the user presses X without having navigated first
- **THEN** the search executes exactly as if the Search button were clicked

#### Scenario: Y toggles the trade browser
- **WHEN** the price check window is shown and the user presses Y twice
- **THEN** the built-in trade browser opens on the first press and closes on the second

#### Scenario: LB switches the preset
- **WHEN** the parsed item has more than one filter preset and the user presses LB repeatedly
- **THEN** each press activates the next preset, wrapping around to the first

#### Scenario: RB jumps a filter section
- **WHEN** the item has several filter sections and the user presses RB
- **THEN** focus (or the view) lands on the first row of the next filter section, wrapping around after the last

#### Scenario: Button mapped to none
- **WHEN** a button is assigned none in the configuration and the user presses it while the overlay is active
- **THEN** no intent is produced and nothing happens

### Requirement: Shortcut actions follow the hint bar
A shortcut button SHALL perform its advertised action in every state in which the hint bar shows it and the equivalent mouse control is available. Shortcut actions SHALL not depend on unrelated UI state such as component reference bindings.

#### Scenario: X executes Search after the search was reset
- **WHEN** the search has been reset to the Search-button state (for example after changing filters or a fresh item of the same type is shown) and the user presses X
- **THEN** the search executes with the current filters, replacing the Search button with the results view, without any mouse use

### Requirement: Left stick navigation
While the overlay is active, left-stick deflection beyond the configured dead-zone SHALL produce the same directional intents as the corresponding d-pad direction, re-triggering while the stick stays deflected past the dead-zone. Returning the stick inside the dead-zone SHALL stop the movement.

#### Scenario: Stick held down
- **WHEN** the user holds the left stick past the dead-zone in the down direction
- **THEN** focus moves one row down and keeps stepping while the stick is held

#### Scenario: Stick returned to center
- **WHEN** the user releases the stick back inside the dead-zone
- **THEN** the movement stops

### Requirement: Focus memory
Navigation SHALL remember the last focused row per navigable window across hide/show, keyed by the window's focus key (for the price check window, the item type of the shown item). When a remembered window is shown again, the first directional press SHALL restore focus on the remembered row index, clamped to the current number of rows, instead of the first row. The memory SHALL be kept in memory only and lost on app restart.

#### Scenario: Reopen the same item type
- **WHEN** the user navigates to row 5 of a ring price check, closes the window, and price-checks another ring
- **THEN** the first directional press places focus on row 5

#### Scenario: Different item type
- **WHEN** the user navigates to row 5 of a ring price check and then price-checks a gem
- **THEN** the first directional press places focus on the first row

#### Scenario: Remembered row no longer exists
- **WHEN** the remembered row index exceeds the rows of the reopened window
- **THEN** focus lands on the last row

### Requirement: Adaptive input hints in the price check window
While the price check window is shown, it SHALL display an input hint bar only after the navigation layer has dispatched at least one intent since the window was last shown. The bar SHALL reflect the source of the most recent dispatched intent, gamepad or keyboard, and SHALL switch immediately when the other source dispatches. The bar SHALL hide when the window hides, and a newly shown window SHALL start with the bar hidden again.

#### Scenario: Hidden until the first intent
- **WHEN** the price check window is shown and the user has only used the mouse in it
- **THEN** no hint bar is displayed

#### Scenario: Appears on the first gamepad intent
- **WHEN** the user presses d-pad down (or any other mapped gamepad button) in a freshly shown window
- **THEN** the hint bar appears showing the gamepad button hints

#### Scenario: Switches to keyboard hints
- **WHEN** the hint bar is showing gamepad hints and the user presses ArrowDown
- **THEN** the bar switches to the keyboard hints (arrows move focus, Enter activates)

#### Scenario: Switches back to gamepad
- **WHEN** the bar shows keyboard hints and the user presses a mapped gamepad button
- **THEN** the bar switches back to the gamepad hints

#### Scenario: Shortcut action wakes the bar
- **WHEN** the user presses X in a freshly shown window without navigating first
- **THEN** the search executes and the hint bar appears showing the gamepad hints

#### Scenario: Hidden state resets per show
- **WHEN** the hint bar is visible, the window closes, and a new price check is opened
- **THEN** the bar is hidden again until the next gamepad or keyboard intent

### Requirement: Hint bar content follows the configured assignments
The hint bar's gamepad mode SHALL list the buttons with their configured intents from the gamepad navigation configuration, so a remapped button always shows its current assignment, and a button assigned none SHALL NOT be listed. Movement SHALL be represented as a single hint for the directional input. The keyboard mode SHALL show the fixed hints: arrows move the focus and Enter activates. Labels SHALL use the same localized intent labels as the gamepad settings page.

#### Scenario: Default assignment chips
- **WHEN** the hint bar shows gamepad hints under the default configuration
- **THEN** the chips match the default map: A activates, B goes back, X searches, Y toggles the browser, LB switches preset, RB jumps a filter section, alongside the movement hint

#### Scenario: Remapped button is reflected
- **WHEN** the user reassigns X from search to preset in the settings and the hint bar shows gamepad hints
- **THEN** the X chip shows the preset action, not search

#### Scenario: Unmapped button is not listed
- **WHEN** a button is assigned none in the configuration
- **THEN** that button has no chip in the hint bar

#### Scenario: Keyboard hints are fixed
- **WHEN** the bar shows keyboard hints
- **THEN** it lists the arrow keys as movement and Enter as activation, regardless of configuration

### Requirement: Deferred game focus after a gamepad back press
While the overlay is active and the back chain unpins or closes it in response to a gamepad button, the main process SHALL return focus to the game only after every gamepad button held at that moment is released. The overlay SHALL become pass-through immediately. A short safety timeout SHALL return focus if the releases are not observed, and activating the overlay again before the focus return SHALL cancel the pending focus.

#### Scenario: B closes the overlay while held
- **WHEN** the overlay is active with no closeable popover or window and the user presses B
- **THEN** the overlay becomes pass-through immediately and the game regains focus only after B is released

#### Scenario: Game does not receive the closing press
- **WHEN** the game regains focus after the deferred return
- **THEN** it did not process the B press that closed the overlay, so the in-game inventory is unchanged

#### Scenario: Close with no gamepad button held
- **WHEN** the overlay is closed by a keyboard or mouse action while no gamepad button is held
- **THEN** the game regains focus immediately

#### Scenario: Release is not observed
- **WHEN** the safety timeout expires before all held gamepad buttons are released
- **THEN** the game regains focus anyway

#### Scenario: Overlay reactivated while focus is pending
- **WHEN** the overlay is activated again before the deferred focus return
- **THEN** the pending return is canceled and the overlay keeps focus
