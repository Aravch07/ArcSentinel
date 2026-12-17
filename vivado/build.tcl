set root [file dirname [file dirname [file normalize [info script]]]]
set build [file join $root build]
create_project ArcSentinel [file join $build vivado] -part xc7a35tcpg236-1 -force
add_files [glob [file join $root rtl *.v]]
add_files [file join $root rtl settings.vh]
# Keep the simulation fixture available for both hardware builds.
add_files [file join $root data replay.mem]
if {[llength $argv] > 0 && [lindex $argv 0] eq "excerpts"} {
    add_files [file join $root data excerpts.mem]
    set_property generic {MEMORY_FILE=excerpts.mem} [current_fileset]
}
set_property file_type {Memory Initialization Files} [get_files *.mem]
set_property include_dirs [list [file join $root rtl]] [current_fileset]
add_files -fileset constrs_1 [file join $root vivado basys3.xdc]
add_files -fileset sim_1 [file join $root sim top_tb.v]
set_property top arcsentinel_top [current_fileset]
set_property top top_tb [get_filesets sim_1]
launch_runs synth_1 -jobs 2
wait_on_run synth_1
if {[get_property PROGRESS [get_runs synth_1]] ne "100%"} {error "Synthesis failed"}
launch_runs impl_1 -to_step write_bitstream -jobs 2
wait_on_run impl_1
if {[get_property PROGRESS [get_runs impl_1]] ne "100%"} {error "Implementation failed"}
open_run impl_1
report_utilization -file [file join $build utilization.txt]
report_timing_summary -file [file join $build timing.txt]
file copy -force [file join [get_property DIRECTORY [get_runs impl_1]] arcsentinel_top.bit] [file join $build ArcSentinel.bit]
