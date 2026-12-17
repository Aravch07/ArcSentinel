module sample_input #(
    parameter WIDTH = 16,
    parameter CAPTURE_SIZE = 128,
    parameter CYCLES_PER_SAMPLE = 400,
    parameter MEMORY_FILE = "replay.mem"
)(
    input wire clk, reset,
    input wire [1:0] capture,
    output reg signed [WIDTH-1:0] sample,
    output reg valid,
    output reg done
);
    localparam INDEX_WIDTH = $clog2(CAPTURE_SIZE);
    localparam TIMER_WIDTH = CYCLES_PER_SAMPLE > 1 ? $clog2(CYCLES_PER_SAMPLE) : 1;
    reg [INDEX_WIDTH-1:0] index;
    reg [TIMER_WIDTH-1:0] timer;
    (* rom_style = "block" *) reg [WIDTH-1:0] memory [0:4*CAPTURE_SIZE-1];

    wire read_sample = !reset && !done && timer == 0;
    wire [INDEX_WIDTH+1:0] address = {capture, index};

    initial $readmemh(MEMORY_FILE, memory);
    always @(posedge clk)
        if (read_sample)
            sample <= memory[address];

    always @(posedge clk) begin
        if (reset) begin
            index <= 0;
            timer <= 0;
            valid <= 0;
            done <= 0;
        end else begin
            valid <= read_sample;
            if (read_sample) begin
                timer <= CYCLES_PER_SAMPLE - 1;
                if (index == CAPTURE_SIZE - 1)
                    done <= 1;
                else
                    index <= index + 1'b1;
            end else if (timer != 0) begin
                timer <= timer - 1'b1;
            end
        end
    end
endmodule
