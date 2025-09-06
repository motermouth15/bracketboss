import React from 'react';
import { FaBan } from 'react-icons/fa';
import './ScheduleView.css';

const ScheduleView = ({ matches, blackoutTimes }) => {
    if (!matches || matches.length === 0) {
        return <p>No matches have been generated for this tournament yet.</p>;
    }

    const scheduledMatches = matches.filter(m => m.scheduled_start_time);
    const blackoutEvents = (blackoutTimes || []).map(b => ({
        ...b,
        type: 'blackout',
        start: new Date(b.start),
        end: new Date(b.end)
    }));

    const allEvents = [
        ...scheduledMatches.map(m => ({ ...m, type: 'match', start: new Date(m.scheduled_start_time) })),
        ...blackoutEvents
    ].sort((a, b) => a.start - b.start);


    if (allEvents.length === 0) {
        return <p>The schedule has not been generated yet. An admin can generate it from the "Admin Actions" panel.</p>;
    }

    const formatTime = (dateString) => {
        if (!dateString) return 'Unscheduled';
        return new Date(dateString).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    };

    let lastDate = null;

    return (
        <div className="schedule-view-container">
            <div className="schedule-list">
                {allEvents.map((event, index) => {
                    const eventDateStr = event.start.toLocaleDateString();
                    const showDateHeader = eventDateStr !== lastDate;
                    lastDate = eventDateStr;

                    const eventKey = event.type === 'match' ? `match-${event.id}` : `blackout-${index}`;

                    return (
                        <React.Fragment key={eventKey}>
                            {showDateHeader && (
                                <h3 className="schedule-date-header">
                                    {event.start.toLocaleDateString([], {
                                        weekday: 'long',
                                        year: 'numeric',
                                        month: 'long',
                                        day: 'numeric',
                                    })}
                                </h3>
                            )}
                            {event.type === 'blackout' ? (
                                <div className="schedule-item blackout-item">
                                    <div className="schedule-time">
                                        {formatTime(event.start)}
                                    </div>
                                    <div className="schedule-details">
                                        <span className="match-players">
                                            <FaBan className="blackout-icon" />
                                            BLACKOUT PERIOD
                                        </span>
                                        <span className="match-round">
                                            Ends at {formatTime(event.end)}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <div className="schedule-item">
                                    <div className="schedule-time">
                                        {formatTime(event.scheduled_start_time)}
                                    </div>
                                    <div className="schedule-details">
                                        <span className="match-players">
                                            {event.player1_name || event.player1_placeholder || 'TBD'} vs {event.player2_name || event.player2_placeholder || 'TBD'}
                                        </span>
                                        <span className="match-round">
                                            Round {event.round_number} - Match {event.match_in_round}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </React.Fragment>
                    );
                })}
            </div>
        </div>
    );
};

export default ScheduleView;