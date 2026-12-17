`timescale 1ns/1ps
`include "settings.vh"
module top_tb;
    reg clk = 0, btnC = 1;
    always #5 clk = !clk;
    reg [1:0] sw = 0;
    wire [6:0] led, seg;
    wire [3:0] an;
    wire dp;
    integer samples, capture, trace_file, sample_index = 0;
    reg [6:0] expected_led, expected_seg;

    arcsentinel_top #(.CYCLES_PER_SAMPLE(3), .MEMORY_FILE("replay.mem")) dut (
        .clk(clk), .btnC(btnC), .sw(sw), .led(led), .seg(seg), .an(an), .dp(dp)
    );

    always @(posedge clk) begin : write_trace
        reg signed [15:0] consumed_sample;
        if (dut.reset) begin
            sample_index = 0;
        end else if (dut.valid) begin
            consumed_sample = dut.sample;
            #1;
            $fdisplay(trace_file, "%0d,%0d,%0d,%0d,%0d", dut.capture, sample_index,
                      consumed_sample, dut.state, dut.baseline);
            sample_index = sample_index + 1;
        end
    end

    initial begin
        trace_file = $fopen("board_trace.csv", "w");
        if (!trace_file) $fatal(1, "Could not open trace file");
        $fdisplay(trace_file, "capture,index,sample,state,baseline");
        $dumpfile("board.vcd");
        $dumpvars(0, top_tb);
        for (capture = 0; capture < 4; capture = capture + 1) begin
            @(negedge clk);
            btnC = 1;
            sw = capture[1:0];
            repeat (8) @(negedge clk);
            btnC = 0;
            samples = 0;
            while (!led[6]) begin
                @(negedge clk);
                if (dut.valid) samples = samples + 1;
            end
            repeat (4) @(negedge clk);
            case (capture)
                0: begin expected_led = 7'b1000001; expected_seg = 7'b1000000; end
                1: begin expected_led = 7'b1010010; expected_seg = 7'b1111001; end
                2: begin expected_led = 7'b1010100; expected_seg = 7'b0100100; end
                3: begin expected_led = 7'b1111000; expected_seg = 7'b0110000; end
            endcase
            if (led !== expected_led || seg !== expected_seg || an !== 4'b1110 || dp !== 1'b1
                || samples != `ARC_CAPTURE_SIZE || dut.valid !== 1'b0)
                $fatal(1, "Capture %0d failed: led=%b seg=%b samples=%0d", capture, led, seg, samples);
        end
        $fclose(trace_file);
        $display("PASS: all four ROM captures, LED states, seven-segment outputs and sample counts");
        $finish;
    end

    initial begin
        #100000;
        $fatal(1, "Replay timeout");
    end
endmodule
