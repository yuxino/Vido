import AppKit
import Foundation
let file = URL(fileURLWithPath: FileManager.default.currentDirectoryPath).appendingPathComponent("VidoLocalInput")
let child = Process()
child.executableURL = file
child.arguments = ["--run-once"]
guard FileManager.default.isExecutableFile(atPath:file.path),
      child.arguments == ["--run-once"] else { exit(2) }
guard Array(CommandLine.arguments.dropFirst()) == ["--run-once"] else {
    print("Offline plan only. No child process, no window. argv:", [file.lastPathComponent] + (child.arguments ?? []))
    exit(0)
}
guard ProcessInfo.processInfo.environment["GITHUB_ACTIONS"]=="true",
      ProcessInfo.processInfo.environment["VIDO_HOST"]=="github-hosted",
      ProcessInfo.processInfo.environment["GITHUB_REPOSITORY"]=="yuxino/Vido" else { exit(4) }
let ws = NSWorkspace.shared
guard let prior=ws.frontmostApplication else { print("no prior foreground"); exit(78) }
let start=ProcessInfo.processInfo.systemUptime
let seconds={ProcessInfo.processInfo.systemUptime-start}
try child.run()
var active=false, stopped=false
while child.isRunning {
    RunLoop.current.run(until: Date(timeIntervalSinceNow:0.025))
    if !child.isRunning { break }
    let t=seconds(), front=ws.frontmostApplication
    if front?.processIdentifier==child.processIdentifier {
        if !active { print("test active",t) }
        active=true
    } else if (active || front != prior) && !stopped {
        print("lost foreground",t); stopped=true; child.terminate()
    }
    if t>=24.65 && !stopped { print("deadline",t); stopped=true; child.terminate() }
    if t>=24.9 && child.isRunning { kill(child.processIdentifier,SIGKILL);break }
}
child.waitUntilExit()
print("exited",!child.isRunning,"status",child.terminationStatus,"duration",seconds(),"observed foreground",active)
RunLoop.current.run(until:Date(timeIntervalSinceNow:0.55))
print("prior foreground restored",ws.frontmostApplication==prior)
if child.terminationStatus == 78 { print("desktop unavailable"); exit(78) }
guard !stopped, active, !child.isRunning, child.terminationStatus == 0,
      ws.frontmostApplication == prior else { exit(1) }
exit(0)
