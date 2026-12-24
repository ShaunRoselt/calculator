using Sandbox.UI;

namespace Roselt;

public sealed class CalculatorWebPanel : WebPanel
{
    public override void OnButtonEvent( ButtonEvent e )
    {
        if ( e.HasCtrl || e.HasAlt )
        {
            base.OnButtonEvent( e );
            return;
        }

        // In the Linux client Steam HTML uses X11 keysyms for these keys.
        // The default panel sends zero or a Windows key code instead. Leave
        // text input and all other events to WebPanel, including modified shortcuts.
        uint key = e.Button switch
        {
            "enter" or "pad_enter" => 0xff0d,
            "backspace" => 0xff08,
            "tab" => 0xff09,
            "left" => 0xff51,
            "up" => 0xff52,
            "right" => 0xff53,
            "down" => 0xff54,
            "equal" => '=',
            "minus" or "pad_minus" => '-',
            "period" or "pad_decimal" => '.',
            "slash" or "pad_divide" => '/',
            "pad_multiply" => 0xffaa,
            "pad_plus" => 0xffab,
            ['p', 'a', 'd', '_', >= '0' and <= '9'] => e.Button[4],
            _ => 0
        };

        if ( key != 0 )
            Surface.TellKey( key, e.KeyboardModifiers, e.Pressed );
        else
            base.OnButtonEvent( e );
    }
}
