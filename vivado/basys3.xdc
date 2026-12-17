set_property -dict {PACKAGE_PIN W5 IOSTANDARD LVCMOS33} [get_ports clk]
create_clock -period 10.000 -name sys_clk [get_ports clk]
set_property -dict {PACKAGE_PIN U18 IOSTANDARD LVCMOS33} [get_ports btnC]
foreach bus {sw led seg an} pins {{V17 V16} {U16 E19 U19 V19 W18 U15 U14} {W7 W6 U8 V8 U5 V5 U7} {U2 U4 V4 W4}} {
    set index 0
    foreach pin $pins {
        set_property -dict [list PACKAGE_PIN $pin IOSTANDARD LVCMOS33] [get_ports [format {%s[%d]} $bus $index]]
        incr index
    }
}
set_property -dict {PACKAGE_PIN V7 IOSTANDARD LVCMOS33} [get_ports dp]
