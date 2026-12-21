#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <sys/file.h>

static NSMenu *submenu(NSMenu *bar, NSString *name) {
    NSMenu *menu = [[NSMenu alloc] initWithTitle:name];
    [bar addItemWithTitle:name action:NULL keyEquivalent:@""].submenu = menu;
    return menu;
}

static void notice(NSString *title, NSString *detail) {
    NSAlert *alert = [NSAlert new];
    alert.messageText = title;
    alert.informativeText = detail;
    [alert addButtonWithTitle:@"好"];
    [alert runModal];
}

@interface Gauge : NSObject <NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate>
@property NSWindow *window;
@property WKWebView *web;
@property NSTask *server;
@property NSURL *home;
@property NSURL *origin;
@property NSMutableString *lines;
@property NSMapTable<WKDownload *, NSArray<NSURL *> *> *exports;
@property NSInteger running;
@property BOOL closing;
@end

@implementation Gauge
- (void)menus {
    NSMenu *bar = [NSMenu new];
    NSMenu *app = submenu(bar, @"GAUGE");
    [app addItemWithTitle:@"关于 GAUGE" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
    [app addItemWithTitle:@"在访达中显示项目数据" action:@selector(showData:) keyEquivalent:@""].target = self;
    [app addItem:NSMenuItem.separatorItem];
    [app addItemWithTitle:@"隐藏 GAUGE" action:@selector(hide:) keyEquivalent:@"h"];
    [app addItemWithTitle:@"退出 GAUGE" action:@selector(terminate:) keyEquivalent:@"q"];
    NSMenu *edit = submenu(bar, @"编辑");
    [edit addItemWithTitle:@"撤销" action:@selector(undo:) keyEquivalent:@"z"];
    [edit addItemWithTitle:@"重做" action:@selector(redo:) keyEquivalent:@"Z"];
    [edit addItem:NSMenuItem.separatorItem];
    [edit addItemWithTitle:@"剪切" action:@selector(cut:) keyEquivalent:@"x"];
    [edit addItemWithTitle:@"拷贝" action:@selector(copy:) keyEquivalent:@"c"];
    [edit addItemWithTitle:@"粘贴" action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:@"全选" action:@selector(selectAll:) keyEquivalent:@"a"];
    NSMenu *window = submenu(bar, @"窗口");
    [window addItemWithTitle:@"项目列表" action:@selector(homePage:) keyEquivalent:@"1"].target = self;
    [window addItemWithTitle:@"重新加载" action:@selector(refresh:) keyEquivalent:@"r"].target = self;
    [window addItem:NSMenuItem.separatorItem];
    [window addItemWithTitle:@"最小化" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [window addItemWithTitle:@"缩放" action:@selector(performZoom:) keyEquivalent:@""];
    [window addItemWithTitle:@"关闭窗口" action:@selector(performClose:) keyEquivalent:@"w"];
    NSApp.mainMenu = bar;
    NSApp.windowsMenu = window;
}

- (void)showData:(id)sender {
    if (_home) [NSWorkspace.sharedWorkspace openURL:_home];
}
- (void)homePage:(id)sender {
    if (_origin) [_web loadRequest:[NSURLRequest requestWithURL:_origin]];
}
- (void)refresh:(id)sender { [_web reload]; }

- (void)fail:(NSString *)detail {
    if (_closing) return;
    _closing = YES;
    notice(@"GAUGE 无法继续运行", detail);
    [NSApp terminate:self];
}

// Only the explicit local installation step imports a workspace. A shared .app starts empty.
- (BOOL)prepareHome:(NSError **)error {
    NSFileManager *fs = NSFileManager.defaultManager;
    NSString *isolated = NSProcessInfo.processInfo.environment[@"GAUGE_TEST_HOME"];
    NSURL *support = [fs URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject;
    NSURL *base = isolated.length ? [NSURL fileURLWithPath:isolated isDirectory:YES]
                                  : [support URLByAppendingPathComponent:@"GAUGE" isDirectory:YES];
    if (![fs createDirectoryAtURL:base withIntermediateDirectories:YES
                       attributes:@{NSFilePosixPermissions:@0700} error:error]) return NO;
    // Also cover launching a second copy of the bundle from another directory.
    int fd = open([base URLByAppendingPathComponent:@"workspace.lock"].fileSystemRepresentation,
                  O_CREAT|O_RDWR|O_CLOEXEC|O_NOFOLLOW,0600);
    if (fd < 0 || flock(fd,LOCK_EX|LOCK_NB)) {
        if (fd >= 0) close(fd);
        [self fail:@"无法锁定项目目录。请检查目录权限，或切换到已经打开的 GAUGE 窗口。"];
        return NO;
    }
    _home = [base URLByAppendingPathComponent:@"data" isDirectory:YES];
    if ([fs fileExistsAtPath:_home.path]) return YES;
    if ([NSProcessInfo.processInfo.arguments containsObject:@"--import-workspace"]) {
        NSURL *root = NSBundle.mainBundle.bundleURL.URLByDeletingLastPathComponent;
        NSURL *src = [root URLByAppendingPathComponent:@"Agent-Studio/data" isDirectory:YES];
        NSData *json = [NSData dataWithContentsOfURL:[src URLByAppendingPathComponent:@"projects.json"]
                                            options:0 error:error];
        if (!json) return NO;
        id index = [NSJSONSerialization JSONObjectWithData:json options:0 error:error];
        if (![index isKindOfClass:NSArray.class]) return NO;
        NSURL *stage = [base URLByAppendingPathComponent:NSUUID.UUID.UUIDString isDirectory:YES];
        if (![fs copyItemAtURL:src toURL:stage error:error] || ![fs moveItemAtURL:stage toURL:_home error:error]) {
            [fs removeItemAtURL:stage error:NULL];
            return NO;
        }
        return YES;
    }
    return [fs createDirectoryAtURL:_home withIntermediateDirectories:NO
                         attributes:@{NSFilePosixPermissions:@0700} error:error];
}

- (void)applicationDidFinishLaunching:(NSNotification *)note {
    [self menus];
    _exports = [NSMapTable strongToStrongObjectsMapTable];
    NSRect area = NSScreen.mainScreen.visibleFrame;
    NSRect size = NSMakeRect(0,0,MIN(1450, area.size.width-48),MIN(936, area.size.height-78));
    _window = [[NSWindow alloc] initWithContentRect:size
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable|NSWindowStyleMaskResizable
        backing:NSBackingStoreBuffered defer:NO];
    _window.releasedWhenClosed = NO;
    _window.title = @"GAUGE";
    _window.delegate = self;
    _window.contentMinSize = NSMakeSize(800,540);
    [_window center];
    [_window setFrameAutosaveName:@"GAUGE"];
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    config.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
    _web = [[WKWebView alloc] initWithFrame:size configuration:config];
    _web.navigationDelegate = self;
    _web.UIDelegate = self;
    _web.allowsBackForwardNavigationGestures = YES;
    _window.contentView = _web;
    [_window makeKeyAndOrderFront:self];
    [NSApp activate];
    NSError *error = nil;
    if (![self prepareHome:&error]) {
        [self fail:error.localizedDescription ?: @"无法读取原项目。原始数据已保留。"];
        return;
    }
    [self startServer];
}

- (void)startServer {
    NSURL *bundle = NSBundle.mainBundle.bundleURL;
    NSURL *runtime = [bundle URLByAppendingPathComponent:@"Contents/Helpers/node"];
    NSURL *app = [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"app"];
    _lines = [NSMutableString string];
    _server = [NSTask new];
    _server.executableURL = runtime;
    _server.currentDirectoryURL = app;
    _server.arguments = @[@"studio/server.mjs", @"--desktop"];
    _server.environment = @{@"HOME":NSHomeDirectory(), @"TMPDIR":NSTemporaryDirectory(),
        @"PATH":@"/usr/bin:/bin:/usr/sbin:/sbin", @"LANG":@"zh_CN.UTF-8",
        @"STUDIO_HOME":_home.path, @"NODE_ENV":@"production", @"DO_NOT_TRACK":@"1"};
    _server.standardInput = [NSPipe pipe];
    NSPipe *output = [NSPipe pipe];
    _server.standardOutput = output;
    _server.standardError = NSFileHandle.fileHandleWithStandardError;
    __weak Gauge *weak = self;
    output.fileHandleForReading.readabilityHandler = ^(NSFileHandle *handle) {
        NSData *bytes = handle.availableData;
        if (bytes.length == 0) { handle.readabilityHandler = nil; return; }
        NSString *part = [[NSString alloc] initWithData:bytes encoding:NSUTF8StringEncoding];
        if (part) dispatch_async(dispatch_get_main_queue(), ^{ [weak receive:part]; });
    };
    _server.terminationHandler = ^(NSTask *task) {
        dispatch_async(dispatch_get_main_queue(), ^{
            [weak fail:@"内置评测服务已停止。请重新打开 GAUGE。若问题持续，请检查数据目录权限和磁盘空间。"];
        });
    };
    NSError *error = nil;
    if (![_server launchAndReturnError:&error]) {
        [self fail:error.localizedDescription];
        return;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 20*NSEC_PER_SEC),dispatch_get_main_queue(), ^{
        if (!weak.origin) [weak fail:@"内置评测服务启动超时。请检查应用是否完整解压。"];
    });
}

- (void)receive:(NSString *)part {
    [_lines appendString:part];
    while ([_lines containsString:@"\n"]) {
        NSUInteger end = [_lines rangeOfString:@"\n"].location;
        NSString *line = [_lines substringToIndex:end];
        [_lines deleteCharactersInRange:NSMakeRange(0,end+1)];
        NSInteger value = [line componentsSeparatedByString:@" "].lastObject.integerValue;
        if ([line hasPrefix:@"GAUGE_READY "] && !_origin && value > 0 && value <= 65535) {
            _origin = [NSURL URLWithString:[NSString stringWithFormat:@"http://127.0.0.1:%ld/", (long)value]];
            [self homePage:nil];
        } else if ([line hasPrefix:@"GAUGE_RUNNING "]) {
            _running = value;
        }
    }
}

- (BOOL)applicationShouldHandleReopen:(NSApplication *)sender hasVisibleWindows:(BOOL)flag {
    [_window makeKeyAndOrderFront:self];
    return YES;
}
- (BOOL)canClose {
    if (_closing) return YES;
    if (_running > 0) {
        notice(@"评测还在运行", @"为保留完整结果，请等待评测完成，或在执行页停止本次评测后退出。");
        return NO;
    }
    return YES;
}
- (BOOL)windowShouldClose:(NSWindow *)sender { return [self canClose]; }
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender { return YES; }
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)sender {
    return [self canClose] ? NSTerminateNow : NSTerminateCancel;
}
- (void)applicationWillTerminate:(NSNotification *)note {
    _closing = YES;
    if (_server.running) {
        NSPipe *pipe = _server.standardInput;
        [pipe.fileHandleForWriting closeFile];
    }
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView { [webView reload]; }
- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action
      decisionHandler:(void (^)(WKNavigationActionPolicy))reply {
    NSString *url = action.request.URL.absoluteString;
    if (_origin && [url hasPrefix:_origin.absoluteString]) {
        reply(action.shouldPerformDownload ? WKNavigationActionPolicyDownload : WKNavigationActionPolicyAllow);
    } else if (_origin && [url hasPrefix:[@"blob:" stringByAppendingString:_origin.absoluteString]]
                        && action.shouldPerformDownload) {
        reply(WKNavigationActionPolicyDownload);
    } else {
        reply(WKNavigationActionPolicyCancel);
    }
}
- (void)webView:(WKWebView *)webView decidePolicyForNavigationResponse:(WKNavigationResponse *)response
      decisionHandler:(void (^)(WKNavigationResponsePolicy))reply {
    BOOL report = [response.response.URL.path isEqualToString:@"/api/export"] &&
                  [response.response.MIMEType isEqualToString:@"text/markdown"];
    reply(report ? WKNavigationResponsePolicyDownload : WKNavigationResponsePolicyAllow);
}
- (void)webView:(WKWebView *)view runOpenPanelWithParameters:(WKOpenPanelParameters *)parameters
 initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSArray<NSURL *> *))reply {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.allowsMultipleSelection = parameters.allowsMultipleSelection;
    panel.canChooseDirectories = NO;
    [panel beginSheetModalForWindow:_window completionHandler:^(NSModalResponse answer) {
        reply(answer == NSModalResponseOK ? panel.URLs : nil);
    }];
}
- (void)webView:(WKWebView *)view navigationAction:(WKNavigationAction *)action didBecomeDownload:(WKDownload *)file {
    file.delegate = self;
}
- (void)webView:(WKWebView *)view navigationResponse:(WKNavigationResponse *)response didBecomeDownload:(WKDownload *)file {
    file.delegate = self;
}
- (void)download:(WKDownload *)file decideDestinationUsingResponse:(NSURLResponse *)response
 suggestedFilename:(NSString *)filename completionHandler:(void (^)(NSURL *))reply {
    NSSavePanel *panel = [NSSavePanel savePanel];
    panel.nameFieldStringValue = filename.lastPathComponent;
    panel.canCreateDirectories = YES;
    [panel beginSheetModalForWindow:_window completionHandler:^(NSModalResponse answer) {
        if (answer != NSModalResponseOK || !panel.URL) { reply(nil); return; }
        NSURL *dest = panel.URL;
        NSString *part = [NSString stringWithFormat:@".%@.part", NSUUID.UUID.UUIDString];
        NSURL *temp = [dest.URLByDeletingLastPathComponent URLByAppendingPathComponent:part];
        [self.exports setObject:@[temp,dest] forKey:file];
        reply(temp);
    }];
}
- (void)downloadDidFinish:(WKDownload *)file {
    NSArray *urls = [_exports objectForKey:file];
    if (!urls) return;
    [_exports removeObjectForKey:file];
    NSURL *src = urls[0], *dest = urls[1];
    if (rename(src.fileSystemRepresentation, dest.fileSystemRepresentation) != 0) {
        [NSFileManager.defaultManager removeItemAtURL:src error:NULL];
        notice(@"导出失败", @"请检查保存位置的写入权限和磁盘空间。");
    }
}
- (void)download:(WKDownload *)file didFailWithError:(NSError *)error resumeData:(NSData *)data {
    NSURL *temp = [_exports objectForKey:file].firstObject;
    if (!temp) return;
    [NSFileManager.defaultManager removeItemAtURL:temp error:NULL];
    [_exports removeObjectForKey:file];
    notice(@"导出失败", error.localizedDescription);
}
@end

int main(void) {
    @autoreleasepool {
        NSApplication *app = NSApplication.sharedApplication;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        __attribute__((objc_precise_lifetime)) Gauge *delegate = [Gauge new];
        app.delegate = delegate;
        [app run];
    }
    return 0;
}
