#import "KoraCallKeepBridge.h"
#import <RNCallKeep/RNCallKeep.h>

@implementation KoraCallKeepBridge

+ (void)reportIncomingCall:(NSString *)uuid
                    caller:(NSString *)caller
                   payload:(NSDictionary *)payload
                completion:(void (^)(void))completion
{
  // The payload travels with CallKeep's didDisplayIncomingCall event to JavaScript.
  [RNCallKeep reportNewIncomingCall:uuid
                             handle:caller
                         handleType:@"generic"
                           hasVideo:NO
                localizedCallerName:caller
                    supportsHolding:YES
                       supportsDTMF:YES
                   supportsGrouping:NO
                 supportsUngrouping:NO
                        fromPushKit:YES
                            payload:payload
              withCompletionHandler:completion];
}

@end
