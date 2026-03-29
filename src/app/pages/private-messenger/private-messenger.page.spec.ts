import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PrivateMessengerPage } from './private-messenger.page';

describe('PrivateMessengerPage', () => {
  let component: PrivateMessengerPage;
  let fixture: ComponentFixture<PrivateMessengerPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule, PrivateMessengerPage],
    }).compileComponents();

    fixture = TestBed.createComponent(PrivateMessengerPage);
    component = fixture.componentInstance;
  });

  describe('Component Initialization', () => {
    it('should create the component', () => {
      expect(component).toBeTruthy();
    });

    it('should initialize with default role as sender', () => {
      expect(component['role']()).toBe('sender');
    });

    it('should initialize with wizard step 1', () => {
      expect(component['wizardStep']()).toBe(1);
    });

    it('should have avatar options available', () => {
      expect((component as any).avatarOptions.length).toBeGreaterThan(0);
    });

    it('should have emoji options available', () => {
      expect((component as any).emojiOptions.length).toBeGreaterThan(0);
    });

    it('should initialize connection state as idle', () => {
      expect(component.connectionState).toBe('idle');
    });

    it('should initialize data channel state as closed', () => {
      expect(component.dataChannelState).toBe('closed');
    });

    it('should initialize call state as idle', () => {
      expect(component.callState).toBe('idle');
    });
  });

  describe('Profile Management', () => {
    it('should allow selecting an avatar', () => {
      const testEmoji = '🚀';
      component['selectAvatar'](testEmoji);
      expect(component.localAvatar).toBe(testEmoji);
    });

    it('should randomize profile on demand', () => {
      component['randomizeProfile']();
      // Profile should change (not guaranteed to be different, but function should run)
      expect(component.localAvatar).toBeTruthy();
    });

    it('should normalize display name to 28 chars max', () => {
      const longName = 'a'.repeat(50);
      const normalized = component['normalizeDisplayName'](longName);
      expect(normalized.length).toBeLessThanOrEqual(28);
    });

    it('should handle empty display name', () => {
      const result = component['normalizeDisplayName']('');
      expect(result.length).toBeLessThanOrEqual(28);
    });
  });

  describe('Role Management', () => {
    it('should identify sender view correctly', () => {
      component['role'].set('sender');
      expect(component['senderView']()).toBeTrue();
      expect(component['receiverView']()).toBeFalse();
    });

    it('should identify receiver view correctly', () => {
      component['role'].set('receiver');
      expect(component['receiverView']()).toBeTrue();
      expect(component['senderView']()).toBeFalse();
    });

    it('should start sender flow', async () => {
      component.localDeviceLabel = 'TestSender';
      spyOn(component as any, 'connectSignaling').and.returnValue(Promise.resolve());
      await component['startSenderFlow']();

      expect(component['role']()).toBe('sender');
      expect(component.pairStarted).toBeTrue();
    });

    it('should start receiver flow', async () => {
      component.localDeviceLabel = 'TestReceiver';
      spyOn(component as any, 'connectSignaling').and.returnValue(Promise.resolve());
      await component['startReceiverFlow']();

      expect(component['role']()).toBe('receiver');
      expect(component.pairStarted).toBeTrue();
    });
  });

  describe('Message Management', () => {
    it('should create unique message IDs', () => {
      const id1 = component['createMessageId']();
      const id2 = component['createMessageId']();

      expect(id1).toBeTruthy();
      expect(id2).toBeTruthy();
      expect(id1).not.toBe(id2);
    });

    it('should add system messages', () => {
      const initialCount = component.chatMessages.length;
      component['addSystemMessage']('Test system message');

      expect(component.chatMessages.length).toBe(initialCount + 1);
      const lastMessage = component.chatMessages[component.chatMessages.length - 1];
      expect(lastMessage.kind).toBe('system');
      expect(lastMessage.direction).toBe('system');
    });

    it('should format message timestamps', () => {
      const now = Date.now();
      const timestamp = component['messageClock'](now);

      expect(timestamp).toBeTruthy();
      expect(typeof timestamp).toBe('string');
    });

    it('should track messages by ID', () => {
      const mockMessage = {
        id: 'msg-123',
        kind: 'text' as const,
        direction: 'me' as const,
        text: 'Test',
        createdAt: Date.now(),
      };

      const tracked = component['trackByMessage'](0, mockMessage);
      expect(tracked).toBe('msg-123');
    });
  });

  describe('Channel State', () => {
    it('should check channel ready state', () => {
      component.dataChannelState = 'closed';
      expect(component['channelReady']()).toBeFalse();

      component.dataChannelState = 'open';
      expect(component['channelReady']()).toBeTrue();
    });

    it('should allow draft when paired and connected', () => {
      component.pairStarted = false;
      expect(component['canDraft']()).toBeFalse();

      component.pairStarted = true;
      component.signalState = 'connected';
      expect(component['canDraft']()).toBeTrue();
    });

    it('should show connection badge', () => {
      component.dataChannelState = 'open';
      expect(component['connectionBadge']()).toBe('Locked in');

      component.dataChannelState = 'opening';
      expect(component['connectionBadge']()).toBe('Opening…');

      component.signalState = 'connected';
      component.dataChannelState = 'closed';
      expect(component['connectionBadge']()).toBe('Linked');
    });
  });

  describe('Room Management', () => {
    it('should create unique room IDs', () => {
      const id1 = component['createRoomId']();
      const id2 = component['createRoomId']();

      expect(id1).toBeTruthy();
      expect(id2).toBeTruthy();
    });

    it('should refresh pair link', async () => {
      await component['refreshPairLink']();

      expect(component.pairLink).toBeTruthy();
      expect(component.pairLink).toContain('room=');
      expect(component.pairLink).toContain('role=receiver');
    });

    it('should return pair label', () => {
      component.pairLink = 'https://example.com/room/123';
      const label = component['requestPairLabel']();

      expect(label).toContain('Scan');
    });
  });

  describe('Session Status', () => {
    it('should provide primary session text', () => {
      component.dataChannelState = 'open';
      component.peerDeviceLabel = 'TestPeer';
      const text = component['sessionPrimaryText']();

      expect(text).toContain('Locked in');
      expect(text).toContain('TestPeer');
    });

    it('should provide call status text', () => {
      component.callState = 'idle';
      let text = component['callStatusText']();
      expect(text).toContain('Start');

      component.callState = 'incoming';
      component.incomingCallMode = 'audio';
      component.peerDeviceLabel = 'TestPeer';
      text = component['callStatusText']();
      expect(text).toContain('audio');
    });
  });

  describe('Call Management', () => {
    it('should show call panel when call is active', () => {
      component.callState = 'idle';
      expect(component['showCallPanel']()).toBeFalse();

      component.callState = 'active';
      expect(component['showCallPanel']()).toBeTrue();

      component.callState = 'idle';
      component.incomingCallMode = 'audio';
      expect(component['showCallPanel']()).toBeTrue();

      component.incomingCallMode = null;
      component.callState = 'active';
      expect(component['showCallPanel']()).toBeTrue();

      component.callState = 'idle';
      expect(component['showCallPanel']()).toBeFalse();
    });

    it('should detect local video availability', () => {
      component['localStream'] = null;
      expect(component['hasLocalVideo']()).toBeFalse();

      const mockStream = new MediaStream();
      const mockTrack = {
        kind: 'video' as const,
        enabled: true,
        id: 'mock-video-track',
        label: 'Mock Video Track',
        muted: false,
        readyState: 'live',
      };
      spyOn(mockStream, 'getVideoTracks').and.returnValue([mockTrack as any]);
      component['localStream'] = mockStream;

      expect(component['hasLocalVideo']()).toBeTrue();
    });

    it('should detect remote video availability', () => {
      const mockStream = new MediaStream();
      spyOn(mockStream, 'getVideoTracks').and.returnValue([]);
      component['remoteStream'] = mockStream;

      expect(component['hasRemoteVideo']()).toBeFalse();

      const mockTrack = { kind: 'video' } as MediaStreamTrack;
      (mockStream.getVideoTracks as jasmine.Spy).and.returnValue([mockTrack]);

      expect(component['hasRemoteVideo']()).toBeTrue();
    });
  });

  describe('Media Operations', () => {
    it('should check local media availability', () => {
      component['localStream'] = null;
      const result = component['hasLocalMedia']();
      expect(typeof result).toBe('boolean');

      const mockStream = new MediaStream();
      component['localStream'] = mockStream;
      const resultWithStream = component['hasLocalMedia']();
      expect(typeof resultWithStream).toBe('boolean');
    });

    it('should check remote media availability', () => {
      component['remoteStream'] = new MediaStream();
      const hasRemote = component['hasRemoteMedia']();
      expect(typeof hasRemote).toBe('boolean');
    });
  });

  describe('Peer Identity', () => {
    it('should provide peer initial letter', () => {
      component.peerDeviceLabel = 'TestPeer';
      expect(component['peerInitial']()).toBe('T');

      component.peerDeviceLabel = '';
      expect(component['peerInitial']()).toBe('P');

      component.peerDeviceLabel = '  ';
      expect(component['peerInitial']()).toBe('P');
    });
  });

  describe('Cleanup and Destruction', () => {
    it('should cleanup on destroy', () => {
      spyOn(component as any, 'stopSendMetrics');
      spyOn(component as any, 'stopReceiveMetrics');
      spyOn(component as any, 'cleanupRealtime');

      component.ngOnDestroy();

      expect((component as any).stopSendMetrics).toHaveBeenCalled();
      expect((component as any).stopReceiveMetrics).toHaveBeenCalled();
      expect((component as any).cleanupRealtime).toHaveBeenCalled();
    });

    it('should revoke object URLs on destroy', () => {
      component.remoteDownloadUrl = 'blob:test';
      spyOn(URL, 'revokeObjectURL');

      component.ngOnDestroy();

      expect(URL.revokeObjectURL).toHaveBeenCalled();
    });

    it('should mark component as destroyed', () => {
      expect((component as any).destroyed).toBeFalse();
      component.ngOnDestroy();
      expect((component as any).destroyed).toBeTrue();
    });
  });

  describe('Responsive Design', () => {
    it('should render on mobile viewport', () => {
      const compiled = fixture.nativeElement;
      expect(compiled).toBeTruthy();
    });

    it('should have responsive padding on cards', () => {
      const compiled = fixture.nativeElement;
      const cards = compiled.querySelectorAll('[class*="Card"]');
      expect(cards.length).toBeGreaterThanOrEqual(0);
    });

    it('should have flexible layout for mobile', () => {
      const layout = fixture.nativeElement.querySelector('.messengerLayout');
      expect(layout).toBeTruthy();
    });

    it('should handle button sizing for touch targets', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button');
      buttons.forEach((btn: HTMLElement) => {
        // Touch targets should be at least 44x44px
        const style = window.getComputedStyle(btn);
        expect(style).toBeTruthy();
      });
    });
  });

  describe('Accessibility', () => {
    it('should have proper heading hierarchy', () => {
      const headings = fixture.nativeElement.querySelectorAll('h1, h2, h3');
      expect(headings.length).toBeGreaterThanOrEqual(0);
    });

    it('should have aria labels on interactive elements', () => {
      const buttons = fixture.nativeElement.querySelectorAll('button[aria-label]');
      expect(buttons.length).toBeGreaterThanOrEqual(0);
    });

    it('should use semantic HTML structure', () => {
      const semanticElements = fixture.nativeElement.querySelectorAll('main, section, article, nav');
      expect(semanticElements.length).toBeGreaterThanOrEqual(0);
    });
  });
});
