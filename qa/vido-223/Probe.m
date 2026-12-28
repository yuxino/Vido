#import <Cocoa/Cocoa.h>
#import <CoreGraphics/CoreGraphics.h>
#import <WebKit/WebKit.h>
#import <fcntl.h>
#import <unistd.h>

static NSString *stateName(WKFullscreenState s) {
    switch(s) {
        case WKFullscreenStateNotInFullscreen: return @"out";
        case WKFullscreenStateEnteringFullscreen: return @"entering";
        case WKFullscreenStateInFullscreen: return @"in";
        case WKFullscreenStateExitingFullscreen: return @"exiting";
    }
    return @"unknown";
}
static NSURL *webDir(void) {
    return [NSURL fileURLWithPath:[NSFileManager.defaultManager.currentDirectoryPath stringByAppendingPathComponent:@"page"] isDirectory:YES];
}
@interface Probe : NSObject <NSApplicationDelegate,WKScriptMessageHandler,WKNavigationDelegate,NSWindowDelegate>
@property(strong) WKWebView *view;
@property(strong) NSWindow *initial;
@property(strong) NSURL *page;
@property(strong) NSFileHandle *log;
@property double start;
@property BOOL ended;
@end
@implementation Probe
- (void)write:(NSString *)type info:(NSDictionary *)info {
    if (!self.log) return;
    NSWindow *w=self.view.window;
    NSDictionary *row=@{@"ms":@((long long)((NSProcessInfo.processInfo.systemUptime-self.start)*1000)),
        @"kind":type,@"native":stateName(self.view.fullscreenState),
        @"appActive":@(NSApp.isActive),@"keyWindow":@(w.isKeyWindow),
        @"original":@(w==self.initial),@"onScreen":@(w.isVisible),
        @"styleFull":@((w.styleMask & NSWindowStyleMaskFullScreen)!=0),@"data":info?:@{}};
    NSData *data=[NSJSONSerialization dataWithJSONObject:row options:0 error:NULL];
    if(data) {
        [self.log writeData:data];
        [self.log writeData:[@"\n" dataUsingEncoding:NSUTF8StringEncoding]];
    }
}
- (void)observeValueForKeyPath:(NSString *)path ofObject:(id)obj change:(NSDictionary *)change context:(void *)ctx {
    if(obj==self.view&&[path isEqual:@"fullscreenState"]){
        [self write:@"native-state" info:nil];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW,350*NSEC_PER_MSEC),dispatch_get_main_queue(),^{
            [self write:@"native-stable" info:nil];
        });
    }
}
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)msg {
    if(!msg.frameInfo.isMainFrame || msg.webView!=self.view || ![msg.body isKindOfClass:NSDictionary.class])return;
    [self write:@"web" info:msg.body];
    if([msg.body[@"event"] isEqual:@"finish"]) [self stop:nil];
}
- (void)webView:(WKWebView *)v decidePolicyForNavigationAction:(WKNavigationAction *)a decisionHandler:(void (^)(WKNavigationActionPolicy))reply {
    reply(a.targetFrame.isMainFrame && [a.request.URL isEqual:self.page] ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
- (void)webView:(WKWebView *)v didFailProvisionalNavigation:(WKNavigation *)nav withError:(NSError *)err {
    [self write:@"navigation-failed" info:@{@"code":@(err.code)}];
}
- (void)lost:(NSNotification *)n {
    if(n.object==self.view.window||n.object==self.initial)
        [self write:@"window" info:@{@"notification":n.name}];
}
- (void)stop:(id)sender {
    if(self.ended)return;
    self.ended=YES;
    [self write:@"finish" info:@{@"timeout":@([sender isKindOfClass:NSTimer.class])}];
    [NSApp terminate:nil];
}
- (BOOL)windowShouldClose:(NSWindow *)w { [self stop:nil];return YES; }
- (void)applicationWillTerminate:(NSNotification *)n {
    [NSNotificationCenter.defaultCenter removeObserver:self];
    if(self.view)[self.view removeObserver:self forKeyPath:@"fullscreenState"];
    [self.view.configuration.userContentController removeScriptMessageHandlerForName:@"evidence"];
    [self.log synchronizeFile];[self.log closeFile];self.log=nil;
}
- (void)applicationDidFinishLaunching:(NSNotification *)n {
    self.start=NSProcessInfo.processInfo.systemUptime;
    NSString *name=[NSString stringWithFormat:@"third-%@.jsonl",NSUUID.UUID.UUIDString];
    NSURL *logURL=[[NSURL fileURLWithPath:NSFileManager.defaultManager.currentDirectoryPath isDirectory:YES] URLByAppendingPathComponent:name];
    int fd=open(logURL.fileSystemRepresentation,O_CREAT|O_EXCL|O_WRONLY|O_NOFOLLOW,0600);
    if(fd<0){[NSApp terminate:nil];return;}
    self.log=[[NSFileHandle alloc] initWithFileDescriptor:fd closeOnDealloc:YES];
    NSMenu *bar=[NSMenu new],*menu=[NSMenu new];
    NSMenuItem *item=[bar addItemWithTitle:@"Vido" action:NULL keyEquivalent:@""];
    item.submenu=menu;
    [menu addItemWithTitle:@"退出核验" action:@selector(terminate:) keyEquivalent:@"q"];
    NSApp.mainMenu=bar;
    NSRect box=NSMakeRect(0,0,820,MIN(704,NSScreen.mainScreen.visibleFrame.size.height-42));
    self.initial=[[NSWindow alloc] initWithContentRect:box styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable backing:NSBackingStoreBuffered defer:NO];
    self.initial.title=@"Vido 2.2.3 · 全屏核验 · 25 秒后自动退出";
    self.initial.delegate=self;
    self.initial.releasedWhenClosed=NO;
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
    // This test host supports the standard API. Default gesture requirements stay in force.
    config.preferences.elementFullscreenEnabled=YES;
    [config.userContentController addScriptMessageHandler:self name:@"evidence"];
    [config.userContentController addScriptMessageHandler:self name:@"shapes"];
    self.view=[[WKWebView alloc] initWithFrame:box configuration:config];
    self.view.navigationDelegate=self;
    self.initial.contentView=self.view;
    [self.view addObserver:self forKeyPath:@"fullscreenState" options:NSKeyValueObservingOptionNew context:NULL];
    for (NSString *event in @[NSWindowDidEnterFullScreenNotification, NSWindowDidExitFullScreenNotification, NSWindowDidBecomeKeyNotification, NSWindowDidResignKeyNotification])
        [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(lost:) name:event object:nil];
    [self.initial center];[self.initial makeKeyAndOrderFront:nil];
    self.page=[webDir() URLByAppendingPathComponent:@"index.html"];
    [self write:@"start" info:@{@"api":@(config.preferences.isElementFullscreenEnabled),@"persistent":@(config.websiteDataStore.isPersistent)}];
    [self.view loadFileURL:self.page allowingReadAccessToURL:webDir()];
    [NSTimer scheduledTimerWithTimeInterval:25 target:self selector:@selector(stop:) userInfo:nil repeats:NO];
}
@end
// In-process AppKit test. Input is delivered to this host's own WKWebView window only.
// Deliberately accept enum values only. No device, text, coordinates, window or key.
static const char *guardCategory(NSEventType type) {
    switch (type) {
        case NSEventTypeLeftMouseDown: return "left-down";
        case NSEventTypeRightMouseDown: return "right-down";
        case NSEventTypeOtherMouseDown: return "other-down";
        case NSEventTypeKeyDown: return "key-down";
        case NSEventTypeScrollWheel: return "scroll";
        case NSEventTypeLeftMouseDragged: return "left-drag";
        default: return NULL;
    }
}

@interface OnlyTestApplication : NSApplication @end
@implementation OnlyTestApplication
- (void)sendEvent:(NSEvent *)e {
    // The test never posts to the app event queue. Stop on every protected category, regardless of physical origin.
    switch(e.type) {
        case NSEventTypeLeftMouseDown: case NSEventTypeRightMouseDown: case NSEventTypeOtherMouseDown:
        case NSEventTypeKeyDown: case NSEventTypeScrollWheel: case NSEventTypeLeftMouseDragged:
            if([self.delegate isKindOfClass:Probe.class]){
                Probe *p=(Probe *)self.delegate;
                const char *category=guardCategory(e.type);
                NSMutableDictionary *details=[@{@"reason":@"outside-input",
                   @"category":category ? @(category) : @"unknown"} mutableCopy];
                if(e.type==NSEventTypeScrollWheel)details[@"momentum"]=@(e.momentumPhase!=NSEventPhaseNone);
                [p write:@"abort" info:details];[p stop:nil];return;
            }
            break;
        default:break;
    }
    [super sendEvent:e];
}
@end

#include <stdbool.h>
enum Action { Wait, SkipActive, RequestOnce };
static inline enum Action activation(bool decided, bool ended, bool launched, bool loaded,
                                     bool ordered, bool attached, bool active) {
    if (decided || ended || !launched || !loaded || !ordered || !attached) return Wait;
    return active ? SkipActive : RequestOnce;
}
static inline bool eligible(bool settled, bool originalAtStart, bool active, bool key,
                            bool visible, bool focused) {
    return settled && originalAtStart && active && key && visible && focused;
}

@interface LocalProbe : Probe
@property BOOL launched,navigationComplete,responderAccepted,decided,decisionComplete,waitLogged;
@property BOOL armed,havePageState,pageVisible,pageFocused;
@property NSInteger step;
@property double changedAt;
@property(copy) NSString *settled;
@property BOOL dragging,dragged,seeked,stable,domIn,startedPlayback;
@property NSInteger moveCount;
@property NSInteger firstFrame;
@property NSInteger firstX;
@end
@implementation LocalProbe
- (void)lost:(NSNotification *)note {
    if(self.ended)return;
    [super lost:note];
    // WKWebView hands off to its own full-screen window only after step 7.
    if(self.step<7 && note.object==self.initial && [note.name isEqual:NSWindowDidResignKeyNotification])
        [self abortRun:@"initial-key-lost"];
}
- (void)applicationDidBecomeActive:(NSNotification *)note {
    if(!self.ended)[self write:@"app-active" info:nil];
}
- (void)webView:(WKWebView *)v didFinishNavigation:(WKNavigation *)nav {
    if(self.ended)return;
    if(v!=self.view||![v.URL isEqual:self.page]||self.navigationComplete){
        [self abortRun:@"unexpected-navigation"];return;
    }
    self.navigationComplete=YES;
    [self write:@"navigation-finished" info:nil];
    dispatch_async(dispatch_get_main_queue(),^{[self considerActivation];});
}
- (void)considerActivation {
    if(self.ended||self.decided||!self.launched||!self.navigationComplete)return;
    if(NSProcessInfo.processInfo.systemUptime-self.changedAt>5.0){[self abortRun:@"no-progress"];return;}
    NSWindow *w=self.initial;
    BOOL ordered=NSApp.isRunning && w.isVisible && w.canBecomeKeyWindow &&
        w.screen!=nil && w.windowNumber>0 && [NSApp.windows containsObject:w];
    BOOL attached=self.responderAccepted && self.view.window==w && w.contentView==self.view &&
        !NSIsEmptyRect(self.view.bounds) && [self.view.URL isEqual:self.page] &&
        self.view.fullscreenState==WKFullscreenStateNotInFullscreen;
    enum Action a=activation(self.decided,self.ended,self.launched,self.navigationComplete,
                             ordered,attached,NSApp.isActive);
    if(a==Wait){
        if(!self.waitLogged){
            self.waitLogged=YES;
            [self write:@"window-pending" info:@{@"ordered":@(ordered),@"attached":@(attached)}];
        }
        return;
    }
    self.decided=YES;
    [self write:@"window-ready" info:@{@"ordered":@(ordered),@"attached":@(attached)}];
    if(a==SkipActive){
        [self write:@"already-active" info:nil];
    }else if(@available(macOS 14.0,*)){
        [self write:@"activation-request" info:nil];
        [NSApp activate];
        [self write:@"activation-return" info:@{@"returnType":@"void"}];
    }else{
        [self abortRun:@"activation-unavailable"];return;
    }
    self.decisionComplete=YES;
}
- (void)pageVisible:(BOOL)visible focused:(BOOL)focused {
    if(!self.havePageState||visible!=self.pageVisible||focused!=self.pageFocused){
        self.havePageState=YES;self.pageVisible=visible;self.pageFocused=focused;
        [self write:@"page-state" info:@{@"visible":@(visible),@"focused":@(focused)}];
    }
}
- (BOOL)inputAllowed:(NSWindow *)w {
    return [self own:w] &&
        eligible(self.decisionComplete,self.armed,NSApp.isActive,w.isKeyWindow,self.pageVisible,self.pageFocused);
}

- (void)abortRun:(NSString *)reason {
    if(self.ended)return;
    [self write:@"abort" info:@{@"reason":reason,@"step":@(self.step)}];
    [self stop:nil];
}
- (void)applicationDidFinishLaunching:(NSNotification *)n {
    [super applicationDidFinishLaunching:n];
    if(!self.log||self.ended)return;
    [self write:@"origin" info:@{@"input":@"AppKit local simulated input",@"physical":@NO}];
    self.initial.restorable=NO;
    self.responderAccepted=[self.initial makeFirstResponder:self.view];
    self.changedAt=NSProcessInfo.processInfo.systemUptime;
    dispatch_async(dispatch_get_main_queue(),^{
        if(self.ended)return;
        self.launched=YES;
        [self write:@"launch-ready" info:@{@"responderAccepted":@(self.responderAccepted)}];
        [self considerActivation];
    });
    [NSTimer scheduledTimerWithTimeInterval:0.15 repeats:YES block:^(NSTimer *timer){
        if(self.ended){[timer invalidate];return;}
        if(NSProcessInfo.processInfo.systemUptime-self.changedAt>5.0){[self abortRun:@"no-progress"];return;}
        if(!self.decided)[self considerActivation];
    }];
}
- (void)applicationDidResignActive:(NSNotification *)n { if(self.log&&!self.ended){[self write:@"app-inactive" info:nil];[self abortRun:@"deactivated"];} }
- (void)applicationWillTerminate:(NSNotification *)n {
    self.ended=YES;
    [self.view.configuration.userContentController removeScriptMessageHandlerForName:@"shapes"];
    [super applicationWillTerminate:n];
}
- (BOOL)own:(NSWindow *)w {
    return !self.ended && w && w==self.view.window && NSApp.isActive && w==NSApp.keyWindow &&
      w.isKeyWindow && w.isVisible && [NSApp.windows containsObject:w] && [self.view.URL isEqual:self.page];
}
- (void)advance {
    self.step++;self.changedAt=NSProcessInfo.processInfo.systemUptime;
}
- (void)mouse:(NSEventType)t window:(NSWindow *)w rect:(NSArray *)rect fraction:(double)f {
    if(![self inputAllowed:w]||w!=self.initial||self.view.fullscreenState!=WKFullscreenStateNotInFullscreen){
        [self abortRun:@"mouse-not-local"];return;
    }
    CGFloat x=[rect[0] doubleValue]+f*[rect[1] doubleValue],y=[rect[2] doubleValue];
    NSPoint pt=NSMakePoint(x,self.view.isFlipped?y:NSHeight(self.view.bounds)-y);
    if(!NSPointInRect(pt,self.view.bounds)){[self abortRun:@"outside-view"];return;}
    NSPoint local=[self.view convertPoint:pt toView:nil];
    NSEvent *e=[NSEvent mouseEventWithType:t location:local modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
        windowNumber:w.windowNumber context:nil eventNumber:0 clickCount:1 pressure:t==NSEventTypeLeftMouseUp?0:1];
    if(!e){[self abortRun:@"mouse-missing"];return;}
    [self write:@"local-mouse" info:@{@"type":@(t),@"fraction":@(f)}];
    [w sendEvent:e];
}
- (void)clickOrDrag:(NSArray *)rect drag:(BOOL)drag advance:(BOOL)advance {
    NSWindow *w=self.view.window;
    if(advance)[self advance];
    [self mouse:NSEventTypeLeftMouseDown window:w rect:rect fraction:drag?0.15:0.5];
    NSArray *path=drag?@[@0.25,@0.37,@0.49,@0.58,@0.63,@0.63]:@[@0.5];
    for(NSUInteger j=0;j<path.count;j++){
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (j+1)*110*NSEC_PER_MSEC),dispatch_get_main_queue(),^{
            [self mouse:j==path.count-1?NSEventTypeLeftMouseUp:NSEventTypeLeftMouseDragged
                window:w rect:rect fraction:[path[j] doubleValue]];
        });
    }
}
- (void)key:(NSString *)key code:(unsigned short)code {
    NSWindow *w=self.view.window;
    NSResponder *r=w.firstResponder;
    if(![self inputAllowed:w]||!(r==self.view||([r isKindOfClass:NSView.class]&&[(NSView *)r isDescendantOf:self.view]))){
        [self abortRun:@"keyboard-not-in-view"];return;
    }
    [self advance];
    BOOL matched=
                     ((self.step==7||self.step==8)&&code==3) || (self.step==9&&code==40);
    [self write:@"local-key" info:@{@"testStep":@(self.step),@"matched":@(matched)}];
    if(!matched){[self abortRun:@"unexpected-test-command"];return;}
    for(NSNumber *kind in @[@(NSEventTypeKeyDown),@(NSEventTypeKeyUp)]){
        if(![self inputAllowed:w]){[self abortRun:@"key-window-changed"];return;}
        NSEvent *e=[NSEvent keyEventWithType:kind.unsignedIntegerValue location:NSZeroPoint modifierFlags:0
          timestamp:NSProcessInfo.processInfo.systemUptime windowNumber:w.windowNumber context:nil characters:key
          charactersIgnoringModifiers:key isARepeat:NO keyCode:code];
        if(!e){[self abortRun:@"key-missing"];return;}
        [w sendEvent:e];
    }
}
- (void)write:(NSString *)type info:(NSDictionary *)data {
    if([type isEqual:@"web"] && data[@"key"]){
        NSMutableDictionary *safe=[data mutableCopy];
        NSString *phase=data[@"phase"];
        BOOL matches=([phase isEqual:@"key"] && [data[@"key"] isEqual:@"f"]) ||
                     ([phase isEqual:@"return"] && [data[@"key"] isEqual:@"k"]);
        [safe removeObjectForKey:@"key"];
        safe[@"expectedCommand"]=@(matches);
        data=safe;
    }
    [super write:type info:data];
    if([type isEqual:@"native-stable"] && self.view.fullscreenState==WKFullscreenStateInFullscreen && [self own:self.view.window])self.stable=YES;
}
- (void)sample:(NSDictionary *)d {
    [self pageVisible:[d[@"visible"] boolValue] focused:[d[@"docFocus"] boolValue]];
    if(self.armed && self.step<7 && (!self.pageVisible||!self.pageFocused)){
        [self abortRun:@"page-focus-lost"];return;
    }
    const double dt=NSProcessInfo.processInfo.systemUptime-self.changedAt;
    if(![self own:self.view.window] || ![d[@"docFocus"] boolValue] || ![d[@"visible"] boolValue]){
        if(self.step>0 && dt>1.2 && self.view.fullscreenState!=WKFullscreenStateEnteringFullscreen &&
           self.view.fullscreenState!=WKFullscreenStateExitingFullscreen)[self abortRun:@"inactive"];
        return;
    }
    if(fabs([d[@"width"] doubleValue]-NSWidth(self.view.bounds))>2 || fabs([d[@"height"] doubleValue]-NSHeight(self.view.bounds))>2)return;
    BOOL inView=self.view.fullscreenState==WKFullscreenStateInFullscreen && [d[@"full"] isEqual:@"player"];
    BOOL outside=self.view.fullscreenState==WKFullscreenStateNotInFullscreen && self.view.window==self.initial && [d[@"full"] isEqual:@"none"];
    if(!self.armed){
        if(self.step!=0||!eligible(self.decisionComplete,outside,NSApp.isActive,self.initial.isKeyWindow,
                                  self.pageVisible,self.pageFocused))return;
        self.armed=YES;
        [self write:@"input-ready" info:@{@"visible":@(self.pageVisible),@"focused":@(self.pageFocused)}];
        return;
    }
    BOOL seek=[d[@"focus"] isEqual:@"seek"];
    BOOL frame=[d[@"ready"] intValue]>=2 && [d[@"frame"] isKindOfClass:NSNumber.class];

    if(self.step==7){
        if(!inView||!self.domIn||!self.stable||!frame||dt<1.15||[d[@"frames"] integerValue]<=self.firstFrame)return;
        if(!seek){[self abortRun:@"lost-seek-in-fullscreen"];return;}
        [self write:@"inside" info:d];self.domIn=NO;self.stable=NO;
        [self key:@"f" code:3];return;
    }
    if(!outside)return;
    switch(self.step){
        case 0:
            if(dt>0.35 && !self.startedPlayback && [d[@"paused"] boolValue] && [d[@"play"] isKindOfClass:NSArray.class]){
                self.startedPlayback=YES;self.step=5;
                [self clickOrDrag:d[@"play"] drag:NO advance:NO];
            }
            return;
        case 5:
            if(![d[@"paused"] boolValue] && frame && [d[@"frames"] intValue]>=3 && [d[@"rail"] isKindOfClass:NSArray.class] && [d[@"rail"] count]==3){
                [self write:@"geometry" info:@{@"width":d[@"rail"][1],@"frame":d[@"frame"]}];
                [self clickOrDrag:d[@"rail"] drag:YES advance:YES];
            }
            return;
        case 6:
            if(self.dragged && self.seeked && frame && dt>0.7 && [d[@"landing"] isKindOfClass:NSDictionary.class]){
                if(!seek){[self abortRun:@"lost-focus-after-drag"];return;}
                [self write:@"after-drag" info:d];self.firstFrame=[d[@"frames"] integerValue];
                [self key:@"f" code:3];
            }
            return;
        case 8:
            if([self.settled isEqual:@"key"] && frame){
                if(!seek){[self abortRun:@"lost-focus-after-exit"];return;}
                [self write:@"before-k" info:d];[self key:@"k" code:40];
            }
            return;
        default:return;
    }
}
- (void)userContentController:(WKUserContentController *)c didReceiveScriptMessage:(WKScriptMessage *)msg {
    if(self.ended)return;
    if(msg.webView!=self.view||!msg.frameInfo.isMainFrame||![msg.frameInfo.request.URL isEqual:self.page]||![msg.body isKindOfClass:NSDictionary.class]){
        [self abortRun:@"wrong-page"];return;
    }
    NSDictionary *d=msg.body;
    if([msg.name isEqual:@"shapes"]){
        if([d[@"sample"] boolValue]){[self sample:d];return;}
        [self write:@"drag-evidence" info:d];
        if(d[@"fail"]){[self abortRun:d[@"fail"]];return;}
        if(self.step!=6||![d[@"trusted"] boolValue])return;
        if([d[@"input"] isEqual:@"pointerdown"]){self.dragging=YES;self.firstX=[d[@"x"] integerValue];}
        if(self.dragging&&[d[@"input"] isEqual:@"pointermove"]&&[d[@"primary"] boolValue]&&
           [d[@"samePointer"] boolValue]&&[d[@"preview"] boolValue]&&[d[@"focus"] isEqual:@"seek"]&&
           ([d[@"held"] boolValue]||[d[@"captured"] boolValue]))self.moveCount++;
        if(self.dragging&&[d[@"input"] isEqual:@"pointerup"]&&self.moveCount>0&&[d[@"x"] integerValue]>self.firstX+20)self.dragged=YES;
        return;
    }
    [self pageVisible:[d[@"visible"] isEqual:@"visible"] focused:[d[@"focused"] boolValue]];
    [super userContentController:c didReceiveScriptMessage:msg];
    if(self.armed && self.step<7 && (!self.pageVisible||!self.pageFocused)){
        [self abortRun:@"page-focus-lost"];return;
    }
    NSString *evt=d[@"event"];
    if([@[@"failure",@"dom-error",@"rejected",@"play-error",@"error"] containsObject:evt]){[self abortRun:evt];return;}
    if([evt isEqual:@"dom-in"]&&[d[@"trusted"] boolValue])self.domIn=YES;
    if([evt isEqual:@"settled"])self.settled=d[@"phase"];
    if([evt isEqual:@"seeked"]&&self.step==6&&[d[@"trusted"] boolValue])self.seeked=YES;
    if(self.step==9&&[evt isEqual:@"handled"]&&[d[@"key"] isEqual:@"k"]){
        if(![d[@"changed"] boolValue]||![d[@"prevented"] boolValue]){[self abortRun:@"k-not-handled"];return;}
        [self write:@"sequence-ended" info:nil];[self stop:nil];
    }
}
@end

int main(int argc,const char **argv) {
    @autoreleasepool {
        if(argc!=2 || strcmp(argv[1],"--run-once"))return 4;
        if(![NSProcessInfo.processInfo.environment[@"GITHUB_ACTIONS"] isEqual:@"true"] ||
           ![NSProcessInfo.processInfo.environment[@"VIDO_HOST"] isEqual:@"github-hosted"])return 4;
        NSDictionary *session=CFBridgingRelease(CGSessionCopyCurrentDictionary());
        CGDirectDisplayID display=CGMainDisplayID();
        if(!session||![session[(__bridge NSString *)kCGSessionOnConsoleKey] boolValue]||
           ![session[(__bridge NSString *)kCGSessionLoginDoneKey] boolValue]||
           !CGDisplayIsActive(display)||CGDisplayIsAsleep(display))return 78;
        __attribute__((objc_precise_lifetime)) LocalProbe *delegate=[LocalProbe new];
        NSApplication *app=[OnlyTestApplication sharedApplication];
        if(![app setActivationPolicy:NSApplicationActivationPolicyRegular])return 5;
        app.delegate=delegate;
        [app run];
    }
    return 0;
}

