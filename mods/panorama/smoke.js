// Only appended by build.py --smoke. Exercise the compiled Panorama controls.
$.Schedule(1, () => {
  const root = $.GetContextPanel();
  const panel = id => {
    const result = root.FindChildTraverse(id);
    if (!result) throw new Error('Missing ' + id);
    return result;
  };
  const hasClass = (id, name) => {
    const node = panel(id);
    return node.BHasClass ? node.BHasClass(name) : node.HasClass(name);
  };
  let checks = 0;
  function check(ok, message) {
    if (!ok) throw new Error(message);
    checks++;
  }
  const press = (...ids) => {
    for (const id of ids) $.DispatchEvent('Activated', panel(id), 'mouse');
  };
  const expect = (id, value) => {
    const actual = panel(id).text;
    check(actual === value, id + ': expected ' + value + ', saw ' + actual);
  };
  const mode = id => press('navigation', 'mode_' + id);
  try {
    press('standard_key_17', 'standard_key_19', 'standard_key_18', 'standard_key_23');
    expect('standard_display', '5');
    expect('collection_entry_0', '5');
    check(hasClass('mode_achievements', 'Hidden'), 'Achievements start hidden');
    mode('settings');
    press('settings_achievements');
    check(hasClass('settings_achievements', 'On'), 'Achievements switch');
    press('settings_back');
    mode('achievements');
    press('award_set_1');
    expect('award_total', '1 of 100 unlocked');
    expect('award_status_2', '1 / 10');
    check(hasClass('award_item_1', 'Earned'), 'First Steps while hidden');
    press('award_filter_Locked');
    check(hasClass('award_item_1', 'Hidden'), 'Locked filter');
    press('award_filter_Unlocked');
    check(hasClass('award_item_2', 'Hidden'), 'Unlocked filter');
    press('award_filter_All', 'settings_back');
    press('standard_key_23');
    expect('standard_display', '8');
    press('standard_memory_4', 'collection_memory');
    expect('collection_entry_0', '8');
    press('standard_key_2', 'standard_memory_1');
    expect('standard_display', '8');
    press('standard_key_2', 'standard_key_12', 'standard_key_17');
    expect('standard_display', '42');
    mode('scientific');
    press('scientific_key_28', 'scientific_key_5');
    expect('scientific_display', '9');
    press('scientific_key_0', 'scientific_key_5');
    expect('scientific_display', '729');
    mode('programmer');
    press('base_HEX', 'programmer_key_25', 'programmer_key_25');
    expect('base_DEC_label', '255');
    press('programmer_bits_open', 'bit_0');
    expect('base_DEC_label', '254');
    mode('date');
    press('date_edit_from', 'calendar_next', 'calendar_prev', 'calendar_today');
    check(!!panel('date_result').text, 'Date result missing');
    press('date_mode_toggle', 'date_mode_shift', 'date_edit_days', 'editor_clear', 'editor_digit_5', 'editor_save');
    expect('date_edit_days_label', '5');
    for (const id of ['currency', 'volume', 'length', 'weight', 'temperature', 'energy', 'area',
      'speed', 'time', 'power', 'data', 'pressure', 'angle']) {
      mode(id);
      const type = id === 'currency' ? 'currency' : 'converter';
      press('unit_from', 'scroll_option_0', 'unit_to', 'scroll_option_1', type + '_key_1', type + '_key_9');
      expect('value_from_label', '1');
      check(!!panel('value_to_label').text && !/NaN|Infinity/.test(panel('value_to_label').text), id);
    }
    mode('currency');
    press('currency_crypto', 'unit_from', 'picker_search_toggle', 'picker_letter_U', 'picker_letter_S',
      'picker_letter_D', 'scroll_option_0');
    check(hasClass('option_picker', 'Hidden'), 'Currency selection');
    mode('settings');
    press('settings_theme', 'theme_option_2', 'settings_language', 'scroll_option_1', 'settings_repeat');
    check(panel('mode_title').text !== 'Settings', 'Language');
    press('settings_link_license');
    check(!!panel('document_line_0').text, 'License');
    press('document_close', 'settings_back');
    mode('graphing');
    press('graph_key_8', 'graph_key_5', 'graph_key_34');
    press('graph_entry_0', 'graph_trace_toggle', 'graph_trace_zone_20');
    check(panel('graph_trace').text.includes('y = 0'), 'Trace: ' + panel('graph_trace').text);
    press('graph_style_0', 'graph_color_0', 'graph_line_0', 'graph_zoom_in', 'graph_zoom_out',
      'graph_options', 'graph_left', 'graph_reset', 'graph_options', 'graph_analyze_0');
    check(!!panel('graph_analysis_row_0').text, 'Analysis: ' + panel('graph_analysis_error').text);
    press('graph_analysis_close');
    for (const id of ['input', 'submit', 'undo', 'redo', 'close_map_ui', 'restore']) {
      check(!root.FindChildTraverse(id), 'Unexpected control ' + id);
    }
    $.Msg('Roselt smoke PASS ', checks);
  } catch (error) {
    $.Msg('Roselt smoke FAIL after ', checks, ': ', error, ' ', error.stack);
  }
});

$.Schedule(1.5, () => {
  const root = $.GetContextPanel();
  const find = id => root.FindChildTraverse(id);
  const press = id => $.DispatchEvent('Activated', find(id), 'mouse');
  const cases = [
    ['graphing', 'graph_key_8', 60], ['programmer', 'base_HEX', 280],
    ['date', 'date_edit_days', 75], ['settings', 'settings_theme', 140],
    ['achievements', 'award_item_1', 300],
  ];
  function measure() {
    if (!cases.length) return;
    const [mode, id, minWidth] = cases.shift();
    press('navigation');
    press('mode_' + mode);
    $.Schedule(0.25, () => {
      const width = find(id).actuallayoutwidth;
      $.Msg('Roselt layout ', id, ': ', width, width >= minWidth ? ' PASS' : ' FAIL');
      measure();
    });
  }
  measure();
});
